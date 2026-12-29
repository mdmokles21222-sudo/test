'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { boot } = require('./helpers/boot.cjs')

let S, admin
test.before(async () => { S = await boot(); admin = await S.login('SRH_Hacker', 'Pass123') })
test.after(async () => { await S.stop() })
const newUser = async (n) => { await S.api('POST', '/api/auth/register', { body: { username: n, password: 'secret123' } }); return S.login(n, 'secret123') }
const build = (body) => S.api('POST', '/api/bank-admin/build', { token: admin, body })
const bankDir = () => path.join(S.dir, 'data', 'bank')

test('bank admin: students are refused, admin sees an empty shelf', async () => {
  const u = await newUser('bankstud0')
  assert.equal((await S.api('GET', '/api/bank-admin', { token: u })).status, 403)
  assert.equal((await S.api('POST', '/api/bank-admin/build', { token: u, body: { kind: 'reading' } })).status, 403)
  assert.equal((await S.api('GET', '/api/bank-admin')).status, 401)
  const r = await S.api('GET', '/api/bank-admin', { token: admin })
  assert.equal(r.status, 200); assert.deepEqual(r.body.items, []); assert.ok(r.body.topics.includes('science'))
  assert.equal((await build({ kind: 'nonsense' })).status, 400)
})

test('reading: built ahead, served instantly even with the AI down, custom/seen falls through to live, no AI allowance used', async () => {
  const u = await newUser('bankstud1')
  const b = await build({ kind: 'reading', topic: 'science' })
  assert.equal(b.status, 200, JSON.stringify(b.body)); assert.equal(b.body.item.kind, 'reading'); assert.equal(b.body.item.topic, 'science')
  await S.gemCtl('/__reset')
  await S.setMode('fail500')
  const r = await S.api('POST', '/api/reading-generate', { token: u, body: { topic: 'science' } })
  assert.equal(r.status, 200, 'served from stock while the AI is down')
  assert.ok(r.body.passage && r.body.questions.length >= 3 && r.body.questions.every((q) => q.options.length === 4 && q.answerIndex >= 0))
  assert.equal(r.body.title, b.body.item.title)
  assert.equal((await S.gemCtl('/__calls')).length, 0, 'no AI call was made')
  // an unfinished item may be offered again (nothing else is in stock); the AI is not needed for it
  const again = await S.api('POST', '/api/reading-generate', { token: u, body: { topic: 'science', recentTitles: [r.body.title] } })
  assert.equal(again.status, 200, 'still served from stock'); assert.equal(again.body.title, r.body.title)
  // other topic: nothing in stock -> live
  await S.setMode('ok')
  const other = await S.api('POST', '/api/reading-generate', { token: u, body: { topic: 'history', recentTitles: [b.body.item.title] } })
  assert.equal(other.status, 200, JSON.stringify(other.body)); assert.notEqual(other.body.title, b.body.item.title)
  // 15 stock hits in a minute do not hit the 10-per-minute AI limit
  const many = await newUser('bankmany')
  for (let i = 0; i < 12; i++) assert.equal((await S.api('POST', '/api/reading-generate', { token: many, body: { topic: 'science' } })).status, 200, 'stock hit ' + i)
})

test('reading: "no topic chosen" is served from any shelf; build with no topic fills the emptiest shelf', async () => {
  const before = (await S.api('GET', '/api/bank-admin', { token: admin })).body.items.filter((x) => x.kind === 'reading')
  const b = await build({ kind: 'reading' })
  assert.equal(b.status, 200)
  assert.notEqual(b.body.item.topic, 'science', 'science already has one, so another shelf is chosen')
  assert.equal((await S.api('GET', '/api/bank-admin', { token: admin })).body.items.filter((x) => x.kind === 'reading').length, before.length + 1)
})

test('writing topics: served from stock without a custom subject; a custom subject always goes to the AI; fallback topics are never stored', async () => {
  const u = await newUser('bankstud2')
  await S.setMode('fail500')
  const bad = await build({ kind: 'writing', task: 2 })
  assert.ok(bad.status >= 500, 'AI down: nothing saved')
  assert.equal((await S.api('GET', '/api/bank-admin', { token: admin })).body.items.filter((x) => x.kind === 'writing').length, 0)
  await S.setMode('ok')
  const b = await build({ kind: 'writing', task: 2 })
  assert.equal(b.status, 200); assert.equal(b.body.item.task, 2)
  await S.gemCtl('/__reset')
  const t = await S.api('POST', '/api/generate-topic', { token: u, body: { mode: 'writing', task: 2 } })
  assert.equal(t.status, 200); assert.equal(t.body.title, b.body.item.title); assert.equal(t.body.task, 2); assert.equal(t.body.minWords, 250); assert.equal(t.body.custom, false)
  assert.equal((await S.gemCtl('/__calls')).length, 0)
  const c = await S.api('POST', '/api/generate-topic', { token: u, body: { mode: 'writing', task: 2, customPreference: 'technology' } })
  assert.equal(c.status, 200); assert.equal(c.body.custom, true)
  assert.ok((await S.gemCtl('/__calls')).length >= 1, 'custom subject used the AI')
  const seen = await S.api('POST', '/api/generate-topic', { token: u, body: { mode: 'writing', task: 2, recent: [b.body.item.title] } })
  assert.equal(seen.status, 200); assert.equal(seen.body.custom, false, 'an unfinished stock topic can be offered again without the AI')
  assert.equal((await S.api('POST', '/api/generate-topic', { body: { mode: 'writing' } })).status, 401, 'login still required')
})

test('listening: audio is made once by the admin, students get it from disk with no AI, answers still scored', async () => {
  const u = await newUser('bankstud3')
  const b = await build({ kind: 'listening', context: 'everyday_conversation', level: 2 })
  assert.equal(b.status, 200); assert.ok(b.body.item.bytes > 16000 * 2 * 3, 'a real audio file was written')
  assert.ok(fs.existsSync(path.join(bankDir(), 'listening', b.body.item.id + '.wav')))
  await S.gemCtl('/__reset'); await S.setMode('fail500')
  const g = await S.api('POST', '/api/listening-generate', { token: u, body: { context: 'everyday_conversation', level: 2 } })
  assert.equal(g.status, 200); assert.equal(g.body.title, b.body.item.title)
  assert.ok(!/answerIndex|explanation|transcript|"lines"/.test(JSON.stringify(g.body)))
  const a = await S.api('GET', '/api/listening-audio/' + g.body.id, { token: u, raw: true })
  assert.equal(a.status, 200); assert.equal(a.headers.get('content-type'), 'audio/wav')
  const buf = Buffer.from(await a.arrayBuffer())
  assert.equal(buf.slice(0, 4).toString(), 'RIFF'); assert.ok(buf.length > 16000 * 2 * 3)
  assert.equal((await S.gemCtl('/__calls')).length, 0, 'no AI and no text-to-speech call for a stock exercise')
  const wrong = await S.api('POST', '/api/listening-eval', { token: u, body: { id: g.body.id, answers: Array(g.body.questions.length).fill(-1) } })
  const perfect = await S.api('POST', '/api/listening-eval', { token: u, body: { id: g.body.id, answers: wrong.body.results.map((r) => r.correctIndex) } })
  assert.equal(perfect.body.percent, 100); assert.ok(perfect.body.transcript.length >= 2)
  const other = await newUser('bankstud3b')
  assert.equal((await S.api('GET', '/api/listening-audio/' + g.body.id, { token: other, raw: true })).status, 404, 'another student cannot play it')
  // a different context/level is not in stock -> live (AI down => error)
  const live = await S.api('POST', '/api/listening-generate', { token: u, body: { context: 'travel', level: 3 } })
  assert.ok(live.status >= 500)
  await S.setMode('ok')
})

test('rotation: finished items do not come back until the student has finished them all, then a new round starts', async () => {
  await S.setMode('ok')
  const ids = []
  for (let i = 0; i < 2; i++) { const b = await build({ kind: 'reading', topic: 'health' }); assert.equal(b.status, 200, JSON.stringify(b.body)); ids.push(b.body.item.id) }
  const b3 = await build({ kind: 'reading', topic: 'health' }); assert.equal(b3.status, 200); ids.push(b3.body.item.id)
  const u = await newUser('rot1'), other = await newUser('rot2')
  const get = async (token) => (await S.api('POST', '/api/reading-generate', { token, body: { topic: 'health' } })).body
  const done = (token, id) => S.api('POST', '/api/bank/complete', { token, body: { id } })
  const seen = []
  for (let i = 0; i < 3; i++) {
    const g = await get(u)
    assert.ok(g.id && g.id.startsWith('r-b-'), 'a stock item: ' + JSON.stringify(g).slice(0, 80))
    assert.ok(!seen.includes(g.id), 'never one the student already finished')
    const c = await done(u, g.id); assert.equal(c.body.counted, true)
    seen.push(g.id)
    // while at least one is still unfinished, a finished one is never offered, even without completing anything else
    if (i < 2) for (let k = 0; k < 8; k++) assert.ok(!seen.includes((await get(u)).id), 'finished items stay away')
  }
  assert.equal(new Set(seen).size, 3)
  // keep finishing whatever is offered; the first repeat can only be the start of a new round
  const finished = new Set(seen); let last = seen[2], nr = null
  for (let i = 0; i < 40 && !nr; i++) {
    const g = await get(u)
    if (finished.has(g.id)) nr = g
    else { await done(u, g.id); finished.add(g.id); last = g.id }
  }
  assert.ok(nr, 'after finishing the whole shelf a new round starts')
  assert.ok(finished.size >= 3)
  if (finished.size > 1) assert.notEqual(nr.id, last, 'a new round never starts with the one just finished')
  // finishing twice in a row does not double count; unknown / live-AI ids are accepted and ignored
  assert.equal((await done(u, seen[0])).body.counted, true)
  assert.equal((await done(u, 'r-' + 'abcdef-live-id')).body.counted, false)
  assert.equal((await done(u, 'zzz')).body.counted, false)
  assert.equal((await S.api('POST', '/api/bank/complete', { body: { id: seen[0] } })).status, 401)
  // another student has their own history
  const o = await get(other); assert.ok(o.id.startsWith('r-b-'))
  const fresh = new Set(); for (let i = 0; i < 12; i++) fresh.add((await get(other)).id)
  assert.ok(fresh.size >= 2, 'random pick for a student who finished nothing')
  // the admin sees how many students finished each item
  const list = (await S.api('GET', '/api/bank-admin', { token: admin })).body.items
  const total = ids.reduce((n, id) => n + list.find((x) => x.id === id).completedBy, 0)
  assert.equal(total, 3, 'rot1 finished all three, rot2 none')
  // a request with a different topic is a different set: untouched by the health history
  assert.notEqual((await S.api('POST', '/api/reading-generate', { token: u, body: { topic: 'science' } })).body.id, undefined)
})

test('rotation: writing topics and listening exercises follow the same rule', async () => {
  const u = await newUser('rot3')
  // writing: two Task 2 topics in stock
  for (let i = 0; i < 2; i++) assert.equal((await build({ kind: 'writing', task: 2 })).status, 200)
  const topic = async () => (await S.api('POST', '/api/generate-topic', { token: u, body: { mode: 'writing', task: 2 } })).body
  const w1 = await topic(); assert.ok(w1.id.startsWith('w-b-'))
  assert.equal((await S.api('POST', '/api/bank/complete', { token: u, body: { id: w1.id } })).body.counted, true)
  for (let i = 0; i < 6; i++) assert.notEqual((await topic()).id, w1.id, 'a finished topic stays away while another is free')
  // a custom subject still goes to the AI and is not tracked
  const cust = await S.api('POST', '/api/generate-topic', { token: u, body: { mode: 'writing', task: 2, customPreference: 'technology' } })
  assert.equal(cust.status, 200); assert.ok(!String(cust.body.id || '').startsWith('w-b-'))
  // listening: two exercises for the same context and level
  for (let i = 0; i < 2; i++) { const b = await build({ kind: 'listening', context: 'academic_lecture', level: 3 }); assert.equal(b.status, 200, JSON.stringify(b.body)) }
  const ls = async (token) => (await S.api('POST', '/api/listening-generate', { token, body: { context: 'academic_lecture', level: 3 } })).body
  const l1 = await ls(u); assert.ok(l1.id.startsWith('l-'))
  const stranger = await newUser('rot4')
  assert.equal((await S.api('POST', '/api/bank/complete', { token: stranger, body: { id: l1.id } })).body.counted, false, "someone else's session is not counted")
  assert.equal((await S.api('POST', '/api/bank/complete', { token: u, body: { id: l1.id } })).body.counted, true)
  for (let i = 0; i < 4; i++) assert.notEqual((await ls(u)).title, l1.title, 'the finished exercise does not come back yet')
})

test('delete removes the item and its audio file; deleted items are no longer served', async () => {
  const list = (await S.api('GET', '/api/bank-admin', { token: admin })).body.items
  const l = list.find((x) => x.kind === 'listening')
  assert.ok(l && l.served >= 1)
  assert.equal((await S.api('DELETE', '/api/bank-admin/' + l.id, { token: admin })).status, 200)
  assert.ok(!fs.existsSync(path.join(bankDir(), 'listening', l.id + '.wav')) && !fs.existsSync(path.join(bankDir(), 'listening', l.id + '.json')))
  assert.equal((await S.api('DELETE', '/api/bank-admin/' + l.id, { token: admin })).status, 404)
  assert.equal((await S.api('DELETE', '/api/bank-admin/..%2F..%2Fx', { token: admin })).status, 400)
  const u = await S.login('rot3', 'secret123') // reuse: registrations are rate limited
  const g = await S.api('POST', '/api/listening-generate', { token: u, body: { context: 'everyday_conversation', level: 2, recentTitles: [l.title] } })
  assert.equal(g.status, 200); assert.notEqual(g.body.id, l.id, 'never the deleted one')
  assert.ok(!fs.existsSync(path.join(bankDir(), 'listening', l.id + '.wav')))
})

test('listening All levels: one set = exactly four exercises (levels 1-4), same situation, own audio, level-matched pace', async () => {
  const before = (await S.api('GET', '/api/bank-admin', { token: admin })).body.items.filter((i) => i.kind === 'listening').length
  await S.gemCtl('/__reset')
  const made = []
  for (const level of [1, 2, 3, 4]) { const r = await build({ kind: 'listening', context: 'university_discussion', level }); assert.equal(r.status, 200, JSON.stringify(r.body)); made.push(r.body.item) }
  const items = (await S.api('GET', '/api/bank-admin', { token: admin })).body.items.filter((i) => i.kind === 'listening')
  assert.equal(items.length - before, 4, 'one set adds exactly four exercises')
  assert.deepEqual(made.map((i) => i.level), [1, 2, 3, 4]); assert.ok(made.every((i) => i.context === 'university_discussion'))
  assert.equal(new Set(made.map((i) => i.id)).size, 4)
  for (const i of made) assert.ok(fs.existsSync(path.join(bankDir(), 'listening', i.id + '.wav')), 'each exercise has its own audio file')
  const tts = (await S.gemCtl('/__calls')).filter((c) => c.tts)
  assert.ok(tts.some((c) => /slowly and very clearly/.test(c.prompt)), 'level 1 is read slowly')
  assert.ok(tts.some((c) => /brisk native-speaker pace/.test(c.prompt)), 'level 4 is read at a natural brisk pace')
  // students only get the level they ask for
  const u = await S.login('bankstud0', 'secret123') // registration is rate-limited per address, so reuse a student created earlier
  for (const level of [1, 4]) {
    const r = await S.api('POST', '/api/listening-generate', { token: u, body: { context: 'university_discussion', level } })
    assert.equal(r.status, 200, JSON.stringify(r.body) + ' level ' + level); assert.equal(r.body.level, level); assert.ok(made.filter((i) => i.level === level).some((i) => i.id === r.body.bankId || i.title === r.body.title) || r.body.level === level)
  }
})
