'use strict'
// Universal API keys + Groq -> Cloudflare -> Gemini routing, against fake Groq / Cloudflare / Gemini servers.
// The fakes are written from the providers' documentation. Nothing here talks to a real provider.
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { boot } = require('./helpers/boot.cjs')
const { passage } = require('./helpers/fake-gemini.cjs')

let S, admin, user, salt = 0
const topic2 = 'Some people think universities should teach practical skills. To what extent do you agree or disagree?'
const essay = () => ({ task: 2, topic: topic2, text: passage(140) + ' essay' + ++salt })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const A = (method, p, body) => S.api(method, p, { token: admin, body })
const snap = async () => (await A('GET', '/api/ai-admin')).body
const evalOnce = (body = essay()) => S.api('POST', '/api/writing-eval', { token: user, body })
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await sleep(100) } return false }
const addKey = (provider, key, label, accountId) => A('POST', '/api/ai-admin/keys', { provider, key, label, accountId })
const keysOf = async (provider) => (await snap()).keys.filter((k) => k.provider === provider)
const provider = async (id) => (await snap()).overview.providers.find((p) => p.id === id)
const setPrimary = (task, primary) => A('POST', '/api/ai-admin/tasks/' + task, { primary })
const setOrder = (task, order) => A('POST', '/api/ai-admin/tasks/' + task, { order })
const orderOf = async (task) => (await snap()).tasks.find((t) => t.id === task).order
const real = async (h) => (await S.ctl(h, '/__calls')).filter((c) => !c.probe && c.path !== '/accounts').length
const gemCalls = async () => (await S.gemCtl('/__calls')).filter((c) => !c.tts).length
const counts = async () => ({ gem: await gemCalls(), groq: await real(S.groq), cf: await real(S.cf) })
const testKey = async (id) => (await A('POST', `/api/ai-admin/keys/${id}/test`)).body
async function reset() {
  await S.setMode('ok')
  await S.ctl(S.groq, '/__mode', { mode: 'ok' }); await S.ctl(S.cf, '/__mode', { mode: 'ok' })
  // a successful test clears any cooldown, exactly like a real recovery
  for (const k of (await snap()).keys) if (k.enabled) await testKey(k.id)
  await S.gemCtl('/__reset'); await S.ctl(S.groq, '/__reset'); await S.ctl(S.cf, '/__reset')
}
const G1 = 'gsk_groqkey_one_1234567', G2 = 'gsk_groqkey_two_7654321', C1 = 'cf-token-one-abcdef123', C2 = 'cf-token-two-abcdef456', GM = 'AIzaGeminiKeyAdded0001'

test.before(async () => {
  S = await boot({ AI_CALLS_PER_MIN: '1000' }, { providers: true })
  admin = await S.login('SRH_Hacker', 'Pass123')
  user = (await S.api('POST', '/api/auth/register', { body: { username: 'prov1', password: 'secret123' } })).body.token
})
test.after(async () => { await S.stop() })

test('key manager: add for every provider, many keys per provider, masked, counted, encrypted at rest, admin only', async () => {
  assert.equal((await S.api('GET', '/api/ai-admin', { token: user })).status, 403)
  assert.equal((await S.api('GET', '/api/ai-admin')).status, 401)
  assert.equal((await S.api('POST', '/api/ai-admin/keys', { token: user, body: { provider: 'groq', key: G1 } })).status, 403)
  assert.equal((await addKey('openai', G1)).status, 400)
  assert.equal((await addKey('groq', 'short')).status, 400)
  let r = await addKey('groq', G1, 'Groq Account 1')
  assert.equal(r.status, 200)
  assert.equal((await addKey('groq', G1)).status, 400, 'the same key cannot be added twice')
  await addKey('groq', G2)
  await addKey('cloudflare', C1, 'Cloudflare Account 1', 'acct123')
  await addKey('gemini', GM, 'Gemini Personal')
  const s = await snap()
  const by = Object.fromEntries(s.overview.providers.map((p) => [p.id, p.keys]))
  assert.deepEqual(by, { groq: 2, cloudflare: 1, gemini: 2 }) // Gemini: the key from the server settings + the one just added
  assert.equal(s.overview.totalKeys, 5)
  const g = s.keys.filter((k) => k.provider === 'groq')
  assert.equal(g[0].label, 'Groq Account 1'); assert.equal(g[1].label, 'Groq account 2', 'a default account name is made up')
  assert.ok(g[0].masked.startsWith('gsk_••••') && g[0].masked.endsWith('4567'))
  const raw = JSON.stringify(s)
  for (const k of [G1, G2, C1, GM]) assert.ok(!raw.includes(k), 'a full key never reaches the browser')
  const files = ['ai-credentials.json', 'ai-state.json', 'ai-secret.key'].map((f) => path.join(S.dir, 'data', f))
  await sleep(800) // saves are debounced
  for (const f of files) assert.ok(fs.existsSync(f), f)
  const creds = fs.readFileSync(files[0], 'utf8')
  assert.ok(!creds.includes(G1) && !creds.includes(C1), 'keys are encrypted on disk')
  assert.match(creds, /v1:/)
  for (const f of files) assert.equal(fs.statSync(f).mode & 0o077, 0, 'private files (0600)')
  assert.ok(!fs.readFileSync(files[1], 'utf8').includes(G1), 'the state file holds no secrets')
  // there is no fixed limit
  for (let i = 0; i < 25; i++) assert.equal((await addKey('groq', `gsk_bulk_key_${String(i).padStart(4, '0')}_xxxxx`)).status, 200)
  assert.equal((await provider('groq')).keys, 27)
  for (const k of (await keysOf('groq')).slice(2)) assert.equal((await A('DELETE', '/api/ai-admin/keys/' + k.id)).status, 200)
  assert.equal((await provider('groq')).keys, 2)
})

test('enable, disable, delete update the list and the counters; a disabled key is never used', async () => {
  await reset()
  const [k1, k2] = await keysOf('groq')
  assert.equal((await A('PATCH', '/api/ai-admin/keys/' + k1.id, { enabled: false })).body.keys.find((k) => k.id === k1.id).enabled, false)
  assert.equal((await provider('groq')).enabledKeys, 1)
  assert.equal((await evalOnce()).status, 200)
  const used = await S.ctl(S.groq, '/__calls')
  assert.ok(used.length > 0 && used.every((c) => c.auth.includes('two_7654321')), 'only the enabled key was used')
  await A('PATCH', '/api/ai-admin/keys/' + k1.id, { enabled: true })
  const extra = (await addKey('groq', 'gsk_to_delete_12345678', 'Temp')).body.keys.find((k) => k.label === 'Temp')
  assert.equal((await provider('groq')).keys, 3)
  assert.equal((await A('DELETE', '/api/ai-admin/keys/' + extra.id)).status, 200)
  assert.equal((await provider('groq')).keys, 2)
  assert.equal((await A('DELETE', '/api/ai-admin/keys/nope')).status, 400)
  void k2
})

test('key test: valid, invalid, rate limit and outage are told apart, with real requests', async () => {
  await reset()
  const [g1, g2] = await keysOf('groq')
  let t = await testKey(g1.id)
  assert.equal(t.test.state, 'valid'); assert.match(t.test.text, /connection successful/i)
  assert.ok((await S.ctl(S.groq, '/__calls')).some((c) => c.probe), 'a real request was sent')
  await S.ctl(S.groq, '/__mode', { mode: 'ok', badKeys: ['groqkey_one'] })
  t = await testKey(g1.id)
  assert.equal(t.test.state, 'invalid'); assert.match(t.test.text, /authentication failed/i)
  assert.equal((await keysOf('groq')).find((k) => k.id === g1.id).status.state, 'invalid')
  assert.equal((await testKey(g2.id)).test.state, 'valid', 'the other key is fine')
  await S.ctl(S.groq, '/__mode', { mode: '429' })
  t = await testKey(g2.id)
  assert.equal(t.test.state, 'error'); assert.match(t.test.text, /rate limited/i, 'a rate limit is not an invalid key')
  await S.ctl(S.groq, '/__mode', { mode: '500' })
  t = await testKey(g2.id)
  assert.equal(t.test.state, 'error'); assert.match(t.test.text, /provider unavailable/i)
  assert.ok(!JSON.stringify(t).includes(G2))
  await S.ctl(S.groq, '/__mode', { mode: 'down' })
  assert.match((await testKey(g2.id)).test.text, /provider unavailable/i)
  assert.equal((await A('POST', '/api/ai-admin/keys/nope/test')).status, 400)
})

test('Groq is the first choice for text jobs; Cloudflare and Gemini see no traffic', async () => {
  await reset()
  for (let i = 0; i < 3; i++) { const r = await evalOnce(); assert.equal(r.status, 200); assert.equal(typeof r.body.overall, 'number') }
  assert.deepEqual(await counts(), { gem: 0, groq: 3, cf: 0 })
  const g = (await S.ctl(S.groq, '/__calls'))[0]
  assert.equal(g.format, 'json_schema'); assert.equal(g.strict, true); assert.equal(g.model, 'openai/gpt-oss-120b')
  const t = (await snap()).tasks
  for (const id of ['writing_eval', 'grammar_correction', 'question_generation', 'script_generation', 'speaking_eval', 'topic_generation', 'speaking_prompts']) {
    const x = t.find((y) => y.id === id)
    assert.equal(x.primary, 'groq', id); assert.deepEqual(x.backups, ['cloudflare', 'gemini'], id)
  }
})

test('Cloudflare adapter follows the official API: native /ai/run, unwrapped json_schema, object answers', async () => {
  await reset()
  assert.equal((await setPrimary('writing_eval', 'cloudflare')).status, 200)
  const r = await evalOnce()
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(typeof r.body.overall, 'number')
  const c = (await S.ctl(S.cf, '/__calls')).filter((x) => !x.probe)
  assert.equal(c.length, 1)
  assert.match(c[0].path, /^\/accounts\/acct123\/ai\/run\/@cf\/meta\/llama-3\.3-70b-instruct-fp8-fast$/)
  assert.equal(c[0].format, 'json_schema'); assert.equal(c[0].wrapped, false, 'the schema is sent as the schema itself, not in an OpenAI-style wrapper')
  assert.ok(c[0].hasMessages && c[0].maxTokens > 256, 'max_tokens is set explicitly (the default is only 256)')
  assert.ok(c[0].token === C1)
  assert.deepEqual(await counts(), { gem: 0, groq: 0, cf: 1 })
  await setPrimary('writing_eval', 'groq')
})

test('Gemini text works through its own keys (REST), and is used when it is the only provider with a key', async () => {
  await reset()
  for (const k of [...(await keysOf('groq')), ...(await keysOf('cloudflare'))]) await A('PATCH', '/api/ai-admin/keys/' + k.id, { enabled: false })
  assert.equal((await evalOnce()).status, 200)
  const c = await counts()
  assert.deepEqual([c.gem > 0, c.groq, c.cf], [true, 0, 0])
  for (const k of [...(await keysOf('groq')), ...(await keysOf('cloudflare'))]) await A('PATCH', '/api/ai-admin/keys/' + k.id, { enabled: true })
})

test('priority order: each job has its own 1st / 2nd / 3rd choice and the app follows it', async () => {
  await reset()
  assert.deepEqual(await orderOf('writing_eval'), ['groq', 'cloudflare', 'gemini'], 'default order')
  for (const id of ['live_voice', 'listening_tts']) assert.deepEqual(await orderOf(id), ['gemini'])
  assert.equal((await setOrder('writing_eval', ['groq', 'groq'])).status, 400, 'a provider can only appear once')
  assert.equal((await setOrder('writing_eval', ['nope'])).status, 400)
  assert.equal((await setOrder('writing_eval', [])).status, 400)
  assert.equal((await setOrder('live_voice', ['groq', 'gemini'])).status, 400, 'voice stays on Gemini')
  // a partial order is completed with the rest, in the default order
  assert.equal((await setOrder('writing_eval', ['gemini'])).status, 200)
  assert.deepEqual(await orderOf('writing_eval'), ['gemini', 'groq', 'cloudflare'])
  // full custom order: Cloudflare, then Gemini, then Groq
  assert.equal((await setOrder('writing_eval', ['cloudflare', 'gemini', 'groq'])).status, 200)
  assert.deepEqual(await orderOf('writing_eval'), ['cloudflare', 'gemini', 'groq'])
  assert.equal((await evalOnce()).status, 200)
  assert.deepEqual(await counts(), { gem: 0, groq: 0, cf: 1 }, '1st priority serves it')
  // 1st priority down: the 2nd priority (Gemini) answers, not the default-chain Groq
  await S.ctl(S.cf, '/__mode', { mode: 'down' })
  assert.equal((await evalOnce()).status, 200)
  let c = await counts()
  assert.ok(c.gem >= 1 && c.groq === 0, 'went to 2nd priority, Groq (3rd) untouched ' + JSON.stringify(c))
  // 1st and 2nd down: the 3rd priority answers
  await reset(); await S.ctl(S.cf, '/__mode', { mode: 'down' }); await S.setMode('fail500')
  assert.equal((await evalOnce()).status, 200)
  c = await counts(); assert.ok(c.groq >= 1)
  // other jobs are not affected by this job's order
  await reset()
  assert.equal((await S.api('POST', '/api/reading-generate', { token: user, body: { topic: 'science' } })).status, 200)
  assert.equal((await real(S.groq)) >= 1 && (await real(S.cf)) === 0, true, 'Reading Questions still starts on Groq')
  // a provider without a key is skipped even if it is 1st priority
  await reset()
  for (const k of await keysOf('cloudflare')) await A('PATCH', '/api/ai-admin/keys/' + k.id, { enabled: false })
  assert.equal((await evalOnce()).status, 200)
  c = await counts(); assert.deepEqual([c.cf, c.groq >= 0, c.gem], [0, true, c.gem])
  assert.ok(c.gem >= 1 && c.groq === 0, 'Cloudflare (1st) skipped, Gemini (2nd) used')
  for (const k of await keysOf('cloudflare')) await A('PATCH', '/api/ai-admin/keys/' + k.id, { enabled: true })
  // older callers that only send a primary still work
  assert.equal((await setPrimary('writing_eval', 'groq')).status, 200)
  assert.deepEqual(await orderOf('writing_eval'), ['groq', 'cloudflare', 'gemini'])
  assert.ok((await snap()).activity.some((a) => /Priority order changed/.test(a.event)))
})

test('failover: Groq down -> Cloudflare (same request, student sees nothing); Gemini untouched', async () => {
  await reset()
  await S.ctl(S.groq, '/__mode', { mode: '429long' })
  const r = await evalOnce()
  assert.equal(r.status, 200); assert.equal(typeof r.body.overall, 'number')
  assert.deepEqual(await counts(), { gem: 0, groq: 2, cf: 1 }, 'both Groq keys were tried first, then Cloudflare answered')
  const s = await snap()
  assert.equal(s.overview.providers.find((p) => p.id === 'groq').state, 'RATE_LIMITED')
  assert.equal(s.overview.status.level, 'backup')
  assert.match(s.overview.status.text, /Cloudflare/)
  assert.ok(s.activity.some((a) => /Backup provider activated/.test(a.event)))
  assert.ok(s.activity.some((a) => /Task completed successfully \(on a backup provider\)/.test(a.event)))
  // while Groq is cooling down it is not called again
  const before = await counts()
  assert.equal((await evalOnce()).status, 200)
  const after = await counts()
  assert.equal(after.groq, before.groq); assert.equal(after.cf, before.cf + 1); assert.equal(after.gem, 0)
})

test('persistence: keys, preferences, activity and cooldowns survive a restart (and the keys still decrypt)', async () => {
  // state from the previous test: Groq is cooling down (40 s)
  await setOrder('speaking_eval', ['cloudflare', 'gemini', 'groq'])
  const keysBefore = (await snap()).keys.map((k) => [k.id, k.masked, k.label])
  const actBefore = (await snap()).activity.length
  await S.restart()
  admin = await S.login('SRH_Hacker', 'Pass123')
  user = (await S.api('POST', '/api/auth/login', { body: { username: 'prov1', password: 'secret123' } })).body.token
  const s = await snap()
  assert.deepEqual(s.keys.map((k) => [k.id, k.masked, k.label]), keysBefore)
  assert.deepEqual(s.tasks.find((t) => t.id === 'speaking_eval').order, ['cloudflare', 'gemini', 'groq'], 'the whole order is remembered')
  assert.ok(s.activity.length >= actBefore, 'activity history is kept')
  assert.equal(s.overview.providers.find((p) => p.id === 'groq').state, 'RATE_LIMITED', 'the cooldown is remembered')
  const r = await evalOnce()
  assert.equal(r.status, 200)
  assert.ok((await real(S.cf)) > 0, 'decrypted keys work after the restart; Cloudflare answers while Groq cools down')
  await setPrimary('speaking_eval', 'groq')
})

test('failover: both Groq keys limited -> Cloudflare; Groq and Cloudflare down -> Gemini', async () => {
  await reset()
  await S.ctl(S.groq, '/__mode', { mode: 'ok', limitedKeys: ['groqkey_one', 'groqkey_two'] })
  assert.equal((await evalOnce()).status, 200)
  let c = await counts()
  assert.equal(c.cf, 1); assert.equal(c.gem, 0)
  await reset()
  await S.ctl(S.groq, '/__mode', { mode: '500' })
  await S.ctl(S.cf, '/__mode', { mode: 'down' })
  const r = await evalOnce()
  assert.equal(r.status, 200, 'the student still gets a finished evaluation'); assert.equal(typeof r.body.overall, 'number')
  c = await counts()
  assert.ok(c.gem >= 1)
  const s = await snap()
  assert.equal(s.overview.status.level, 'backup'); assert.match(s.overview.status.text, /Gemini/)
  assert.ok(s.activity.some((a) => /Provider connection failed/.test(a.event)))
})

test('one key limited: another Groq key is used before leaving Groq', async () => {
  await reset()
  const backups = async () => (await snap()).activity.filter((a) => /Backup provider activated/.test(a.event)).length
  const b0 = await backups()
  await S.ctl(S.groq, '/__mode', { mode: 'ok', limitedKeys: ['groqkey_one'] })
  assert.equal((await evalOnce()).status, 200)
  assert.deepEqual(await counts(), { gem: 0, groq: 2, cf: 0 }, 'the limited key was tried once, then the second Groq key answered; no other provider was touched')
  const calls = await S.ctl(S.groq, '/__calls')
  assert.ok(calls.some((c) => c.auth.includes('one_1234')) && calls.some((c) => c.auth.includes('two_7654') && c.format))
  assert.equal((await provider('groq')).state, 'HEALTHY', 'Groq stays the preferred provider')
  assert.equal(await backups(), b0, 'no backup-provider event: Groq itself kept serving')
})

test('recovery: when Groq works again it becomes the first choice again, by itself', async () => {
  await reset()
  await S.ctl(S.groq, '/__mode', { mode: '429' }) // Retry-After 2s
  assert.equal((await evalOnce()).status, 200)
  assert.ok((await real(S.cf)) >= 1)
  await S.ctl(S.groq, '/__mode', { mode: 'ok' })
  await sleep(2400)
  const cf0 = await real(S.cf)
  assert.equal((await evalOnce()).status, 200) // not verified yet: a verified provider serves, a probe checks Groq
  assert.ok((await real(S.cf)) > cf0 || (await gemCalls()) > 0)
  assert.ok(await until(async () => (await provider('groq')).state === 'HEALTHY'), 'Groq verified by a probe')
  assert.ok((await snap()).activity.some((a) => /Preferred provider recovered/.test(a.event)))
  const g0 = await real(S.groq)
  assert.equal((await evalOnce()).status, 200)
  assert.equal(await real(S.groq), g0 + 1, 'Groq is preferred again')
})

test('Gemini stays the voice provider: voice jobs cannot be moved, and text providers are never voice backups', async () => {
  const s = await snap()
  for (const id of ['live_voice', 'listening_tts']) {
    const t = s.tasks.find((x) => x.id === id)
    assert.equal(t.fixed, true); assert.equal(t.primary, 'gemini'); assert.deepEqual(t.backups, [])
    assert.ok(t.compat.groq.length > 0 && t.compat.cloudflare.length > 0)
    assert.deepEqual(t.compat.gemini, [])
    assert.equal((await setPrimary(id, 'groq')).status, 400)
  }
  assert.equal(s.overview.voice.ok, true)
  // Gemini keys all disabled: voice is reported as unavailable, nothing is sent to a text provider
  const gk = await keysOf('gemini')
  for (const k of gk) await A('PATCH', '/api/ai-admin/keys/' + k.id, { enabled: false })
  const v = (await snap()).overview.voice
  assert.equal(v.ok, false); assert.match(v.text, /Gemini key/)
  assert.ok(!(await S.ctl(S.groq, '/__calls')).some((c) => /voice|audio/i.test(String(c.model))))
  for (const k of gk) await A('PATCH', '/api/ai-admin/keys/' + k.id, { enabled: true })
})

test('all providers down: a controlled temporary failure, never an invented score; recovers by itself', async () => {
  await reset()
  await S.setMode('fail500'); await S.ctl(S.groq, '/__mode', { mode: '500' }); await S.ctl(S.cf, '/__mode', { mode: '500' })
  const r = await evalOnce()
  assert.equal(r.status, 503); assert.equal(r.body.code, 'ai_unavailable'); assert.equal(r.body.overall, undefined)
  assert.match(r.body.error, /try again/i); assert.ok(Number(r.headers.get('retry-after')) >= 1)
  assert.equal((await snap()).overview.status.level, 'attention')
  await reset()
  assert.equal((await evalOnce()).status, 200)
})

test('identical resubmits and double taps do not run twice; bad answers fail over without a cooldown', async () => {
  await reset()
  const b = essay()
  const before = await real(S.groq)
  const [x, y] = await Promise.all([evalOnce(b), evalOnce(b)])
  assert.deepEqual(x.body, y.body)
  assert.deepEqual((await evalOnce(b)).body, x.body)
  assert.equal((await real(S.groq)) - before, 1, 'one provider call for three identical submits')
  await S.ctl(S.groq, '/__mode', { mode: 'schema_bad' })
  assert.equal((await evalOnce()).status, 200)
  assert.ok((await real(S.cf)) >= 1)
  assert.notEqual((await provider('groq')).state, 'RATE_LIMITED'); assert.equal((await provider('groq')).cooldown, 0)
})

test('Cloudflare problems are reported as what they are', async () => {
  await reset()
  const cf = (await keysOf('cloudflare'))[0]
  await S.ctl(S.cf, '/__mode', { mode: 'daily' })
  let t = (await testKey(cf.id)).test
  assert.equal(t.state, 'error'); assert.match(t.text, /rate limited/i, 'daily free allocation used up is a limit, not a bad key')
  await S.ctl(S.cf, '/__mode', { mode: 'nomodel' })
  t = (await testKey(cf.id)).test
  assert.equal(t.state, 'error'); assert.match(t.text, /configuration/i)
  await S.ctl(S.cf, '/__mode', { mode: 'plan' })
  assert.match((await testKey(cf.id)).test.text, /configuration/i)
  await S.ctl(S.cf, '/__mode', { mode: 'auth' })
  assert.equal((await testKey(cf.id)).test.state, 'invalid')
  await S.ctl(S.cf, '/__mode', { mode: 'ok' })
  // Account ID left empty: found automatically when the token sees exactly one account
  const auto = (await addKey('cloudflare', C2, 'Cloudflare Account 2')).body.keys.find((k) => k.label === 'Cloudflare Account 2')
  assert.equal(auto.accountIdSet, false)
  assert.equal((await testKey(auto.id)).test.state, 'valid')
  assert.ok((await S.ctl(S.cf, '/__calls')).some((c) => c.path === '/accounts'))
  assert.equal((await keysOf('cloudflare')).find((k) => k.id === auto.id).accountIdSet, true, 'the detected Account ID is remembered')
  // several accounts: it asks for the Account ID instead of guessing
  await S.ctl(S.cf, '/__mode', { mode: 'ok', accounts: ['a1-account-id', 'a2-account-id'] })
  const multi = (await addKey('cloudflare', 'cf-token-three-abcdef789', 'Cloudflare Account 3')).body.keys.find((k) => k.label === 'Cloudflare Account 3')
  const t3 = (await testKey(multi.id)).test
  assert.equal(t3.state, 'error'); assert.match(t3.text, /configuration/i); assert.match(t3.detail, /Account ID/)
  assert.equal((await addKey('cloudflare', 'cf-token-four-abcdef000', 'x', 'bad id!')).status, 400)
  await A('DELETE', '/api/ai-admin/keys/' + multi.id)
})

test('no keys at all: a plain "not set up" message; the admin screen shows what is missing', async () => {
  for (const k of (await snap()).keys) await A('PATCH', '/api/ai-admin/keys/' + k.id, { enabled: false })
  const r = await evalOnce()
  assert.equal(r.status, 503); assert.equal(r.body.code, 'ai_not_configured')
  assert.match((await snap()).overview.status.text, /No API keys/)
  for (const k of (await snap()).keys) await A('PATCH', '/api/ai-admin/keys/' + k.id, { enabled: true })
})

test('the other jobs use the same chain: Reading questions go to Groq and fall back to Cloudflare', async () => {
  await reset()
  const ok = await S.api('POST', '/api/reading-generate', { token: user, body: { topic: 'science' } })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.ok((await real(S.groq)) >= 1)
  await S.ctl(S.groq, '/__mode', { mode: '429long' })
  const r2 = await S.api('POST', '/api/reading-generate', { token: user, body: { topic: 'history' } })
  assert.equal(r2.status, 200)
  assert.ok(r2.body.questions && r2.body.questions.length >= 3)
  assert.ok((await real(S.cf)) >= 1)
  await reset()
})

// ------------------------------------------------------------------------------------------------ API key health monitor
const lightCalls = async () => S.ctl(S.groq, '/__light')
const chatCalls = async () => (await S.ctl(S.groq, '/__calls')).length

test('monitor: a key check costs no AI tokens and failures are told apart (auth, rate limit, outage, network)', async () => {
  await reset()
  await S.ctl(S.groq, '/__mode', { mode: 'ok', light: true }); await S.ctl(S.groq, '/__reset')
  const [g1, g2] = await keysOf('groq')
  let t = (await testKey(g1.id)).test
  assert.equal(t.state, 'valid'); assert.match(t.text, /connection successful/i)
  assert.equal((await lightCalls()).length, 1, 'one free "list models" request')
  assert.equal(await chatCalls(), 0, 'no completion request, so no tokens used')
  await S.ctl(S.groq, '/__mode', { mode: 'ok', light: true, badKeys: ['groqkey_one'] })
  t = (await testKey(g1.id)).test
  assert.equal(t.state, 'invalid'); assert.match(t.text, /authentication failed/i)
  const row = (await keysOf('groq')).find((k) => k.id === g1.id)
  assert.equal(row.kind, 'auth'); assert.equal(row.method, 'light'); assert.ok(row.lastFailAt, 'last failed test is saved')
  await S.ctl(S.groq, '/__mode', { mode: '429', light: true })
  t = (await testKey(g2.id)).test
  assert.equal(t.state, 'error'); assert.match(t.text, /rate limited/i)
  await S.ctl(S.groq, '/__mode', { mode: '500', light: true })
  assert.match((await testKey(g2.id)).test.text, /provider (outage|unavailable)/i)
  await S.ctl(S.groq, '/__mode', { mode: 'down', light: true })
  t = (await testKey(g2.id)).test
  assert.equal(t.state, 'error'); assert.match(t.text, /network/i)
  assert.equal(await chatCalls(), 0, 'still no completion requests after all those checks')
  assert.equal((await keysOf('groq')).find((k) => k.id === g2.id).kind, 'network')
  await S.ctl(S.groq, '/__mode', { mode: 'ok', light: true })
  await testKey(g1.id); t = (await testKey(g1.id)).test
  assert.equal(t.state, 'valid')
  assert.ok((await keysOf('groq')).find((k) => k.id === g1.id).lastOkAt, 'last successful test is saved')
})

test('monitor: dashboard numbers come from saved results and add up; disabled keys are not tested', async () => {
  await reset()
  await S.ctl(S.groq, '/__mode', { mode: 'ok', light: true, badKeys: ['groqkey_two'] }); await S.ctl(S.groq, '/__reset')
  const groq = await keysOf('groq'), [g1, g2] = groq
  const before = (await snap()).monitor
  assert.equal(before.total.total, (await snap()).keys.length)
  await A('PATCH', '/api/ai-admin/keys/' + g1.id, { enabled: false })
  const r = await A('POST', '/api/ai-admin/test-all')
  assert.equal(r.status, 200); assert.equal(r.body.run.running, false)
  const enabled = (await snap()).keys.filter((k) => k.enabled).length
  assert.equal(r.body.run.checked, enabled, 'every enabled key was checked, disabled ones were not')
  assert.equal((await lightCalls()).filter((c) => c.auth.includes('groqkey_one')).length, 0, 'the disabled key was never contacted')
  const m = (await snap()).monitor, T = m.total
  assert.equal(T.active + T.failed + T.disabled + T.cooldown + T.unverified, T.total, 'categories add up to the total')
  assert.ok(T.disabled >= 1); assert.ok(T.failed >= 1, 'the rejected key counts as failed')
  assert.equal((await keysOf('groq')).find((k) => k.id === g2.id).category, 'failed')
  const pg = m.providers.find((p) => p.id === 'groq')
  assert.equal(pg.total, groq.length); assert.equal(pg.active + pg.failed + pg.disabled + pg.cooldown + pg.unverified, pg.total)
  assert.ok(m.lastSuccessAt && m.lastFailureAt)
  assert.ok(!JSON.stringify(await snap()).includes(G1) && !JSON.stringify(await snap()).includes(G2), 'no key is ever sent to the browser')
  await A('PATCH', '/api/ai-admin/keys/' + g1.id, { enabled: true })
})

test('monitor: refresh reuses recent results, and only one "test all" runs at a time', async () => {
  await reset()
  await S.ctl(S.groq, '/__mode', { mode: 'ok', light: true, delayMs: 400 }); await S.ctl(S.groq, '/__reset')
  const [a, b] = await Promise.all([A('POST', '/api/ai-admin/test-all'), A('POST', '/api/ai-admin/test-all')])
  const runs = [a.body.run, b.body.run]
  assert.equal(runs.filter((x) => x.running).length, 1, 'the second click is told one is already running')
  assert.equal(runs.filter((x) => !x.running).length, 1)
  const n = (await lightCalls()).length
  const ref = await A('POST', '/api/ai-admin/refresh')
  assert.equal(ref.body.run.checked, 0, 'nothing was re-tested: every key has a fresh success')
  assert.equal((await lightCalls()).length, n)
  const one = await Promise.all([testKey((await keysOf('groq'))[0].id), testKey((await keysOf('groq'))[0].id)])
  assert.equal((await lightCalls()).length, n + 1, 'two simultaneous tests of the same key make one provider request')
  assert.equal(one[0].test.state, 'valid')
})

test('monitor: settings are validated and monitoring never changes routing', async () => {
  assert.equal((await A('PATCH', '/api/ai-admin/monitor', { intervalMin: 2 })).status, 400)
  assert.equal((await A('PATCH', '/api/ai-admin/monitor', { intervalMin: 99999 })).status, 400)
  const ok = await A('PATCH', '/api/ai-admin/monitor', { enabled: false, intervalMin: 30 })
  assert.equal(ok.status, 200); assert.deepEqual({ e: ok.body.monitor.config.enabled, i: ok.body.monitor.config.intervalMin }, { e: false, i: 30 })
  await A('PATCH', '/api/ai-admin/monitor', { enabled: true, intervalMin: 60 })
  assert.equal((await S.api('POST', '/api/ai-admin/test-all', { token: user })).status, 403, 'admin only')
  // failed checks must not push Groq out of the routing order or start a cooldown
  await S.ctl(S.groq, '/__mode', { mode: 'down', light: true })
  for (const k of await keysOf('groq')) await testKey(k.id)
  await S.ctl(S.groq, '/__mode', { mode: 'ok', light: false }); await S.ctl(S.groq, '/__reset'); await S.gemCtl('/__reset')
  const r = await evalOnce(); assert.equal(r.status, 200)
  assert.equal(await real(S.groq), 1, 'the student request still went to Groq first')
  assert.equal(await gemCalls(), 0)
})
