'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { boot } = require('./helpers/boot.cjs')
const { passage } = require('./helpers/fake-gemini.cjs')
const { applyLengthCaps } = require('../ext/writing.cjs')
const wav = require('../ext/wav.cjs')
const { roundHalf, parseJsonLoose, Limiter, countWords } = require('../ext/util.cjs')

test('per-user AI rate limit returns 429 with Retry-After, other users unaffected, audio limit separate', async () => {
  const S = await boot({ AI_CALLS_PER_MIN: '3', AUDIO_RENDERS_PER_5MIN: '1' })
  try {
    const a = await S.login('SRH_Hacker', 'Pass123')
    await S.api('POST', '/api/auth/register', { body: { username: 'ratelimit1', password: 'secret123' } })
    const u = await S.login('ratelimit1', 'secret123')
    const codes = []
    for (let i = 0; i < 5; i++) codes.push((await S.api('POST', '/api/reading-generate', { token: u, body: {} })).status)
    assert.deepEqual(codes, [200, 200, 200, 429, 429])
    const r = await S.api('POST', '/api/reading-generate', { token: u, body: {} })
    assert.ok(Number(r.headers.get('retry-after')) >= 1)
    assert.match(r.body.error, /wait/i)
    assert.equal((await S.api('POST', '/api/reading-generate', { token: a, body: {} })).status, 200, 'another user is not blocked')
    // the writing topic shares the same AI budget; the old speaking topic is not limited by it
    assert.equal((await S.api('POST', '/api/generate-topic', { token: u, body: { mode: 'writing' } })).status, 429)
    // audio: second render in the window is refused
    const g1 = await S.api('POST', '/api/listening-generate', { token: a, body: {} })
    assert.equal((await S.api('GET', '/api/listening-audio/' + g1.body.id, { token: a, raw: true })).status, 200)
    const g2 = await S.api('POST', '/api/listening-generate', { token: a, body: {} })
    assert.equal((await S.api('GET', '/api/listening-audio/' + g2.body.id, { token: a, raw: true })).status, 429)
  } finally { await S.stop() }
})

test('IELTS rounding to nearest half band', () => {
  assert.equal(roundHalf(6.125), 6); assert.equal(roundHalf(6.25), 6.5); assert.equal(roundHalf(6.375), 6.5)
  assert.equal(roundHalf(6.75), 7); assert.equal(roundHalf(6.625), 6.5)
})

test('length caps', () => {
  const all8 = { task: 8, coherence: 8, lexical: 8, grammar: 8 }
  assert.deepEqual(applyLengthCaps(all8, 250, 250), all8)
  assert.equal(applyLengthCaps(all8, 200, 250).task, 5.5)
  assert.equal(applyLengthCaps(all8, 100, 250).grammar, 5.5)
  assert.equal(applyLengthCaps(all8, 40, 250).lexical, 4)
})

test('JSON repair and word counting', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"a":1,}\n```'), { a: 1 })
  assert.deepEqual(parseJsonLoose('Sure! {"a":[1,2,]} hope that helps'), { a: [1, 2] })
  assert.equal(parseJsonLoose('nope'), null)
  assert.equal(countWords("It's a well-known fact, isn't it?"), 6)
})

test('WAV: raw PCM and RIFF both decode; resample length; header is valid', () => {
  const pcm = Buffer.alloc(24000 * 2) // 1 s of silence at 24 kHz
  const raw = wav.decodeModelAudio(pcm.toString('base64'), 'audio/L16;codec=pcm;rate=24000')
  assert.equal(raw.sampleRate, 24000); assert.equal(raw.samples.length, 24000)
  const out = wav.toWav(raw.samples, 24000)
  const back = wav.decodeModelAudio(out.toString('base64'), 'audio/wav')
  assert.equal(back.samples.length, 24000); assert.equal(back.sampleRate, 24000)
  assert.equal(wav.resample(raw.samples, 24000, 16000).length, 16000)
  assert.throws(() => wav.decodeModelAudio('', 'audio/wav'))
})

test('Limiter', () => {
  const l = new Limiter(2, 1000)
  assert.equal(l.take('x'), 0); assert.equal(l.take('x'), 0); assert.ok(l.take('x') >= 1); assert.equal(l.take('y'), 0)
})
