'use strict'
// Writing Task 1 visuals: the chart data is checked on the server and the written description is built from it.
const test = require('node:test')
const assert = require('node:assert/strict')
const { boot } = require('./helpers/boot.cjs')
const V = require('../ext/visual.cjs')

const L = ['2000', '2010', '2020']
const samples = {
  bar: { kind: 'bar', title: 'Students', unit: 'thousand', labels: L, series: [{ name: 'Japan', values: [20, 30, 45] }] },
  line: { kind: 'line', title: 'Visitors', unit: 'thousand', labels: ['2000', '2005', '2010', '2015'], series: [{ name: 'Art', values: [1, 2, 3, 4] }] },
  pie: { kind: 'pie', title: 'Spending', unit: '%', labels: ['A', 'B', 'C'], series: [{ name: 'Share', values: [50, 30, 20] }] },
  table: { kind: 'table', title: 'Rain', unit: 'mm', labels: ['Spring', 'Summer'], series: [{ name: 'Oslo', values: [50, 70] }, { name: 'Rome', values: [60, 20] }] },
  mixed: { kind: 'mixed', title: 'Sales', unit: 'US$ million', labels: ['2018', '2019', '2020'], series: [{ name: 'Sales', values: [40, 45, 38], style: 'bar' }, { name: 'Profit', values: [5, 7, 4], style: 'line' }] },
  process: { kind: 'process', title: 'Recycling', labels: ['Collect', 'Sort', 'Crush', 'Melt'] },
  map: { kind: 'map', title: 'Town', labels: ['1995', '2020'], places: [{ name: 'Park', row: 0, col: 0, before: true, after: true }, { name: 'Factory', row: 2, col: 3, before: true, after: false }, { name: 'Mall', row: 2, col: 3, before: false, after: true }] },
}

test('every supported kind is accepted and described from its own numbers', () => {
  for (const [k, raw] of Object.entries(samples)) {
    const v = V.normalize(raw, k); assert.ok(v, k)
    const d = V.describe(v)
    if (v.series.length) for (const s of v.series) for (const x of s.values) assert.ok(d.includes(String(x)), `${k}: description mentions ${x}`)
    for (const l of v.labels) assert.ok(d.includes(l), `${k}: description mentions ${l}`)
    for (const p of v.places) assert.ok(d.includes(p.name), `${k}: description mentions ${p.name}`)
    assert.ok(d.length > 40)
  }
  assert.match(V.describe(V.normalize(samples.map, 'map')), /New in 2020: Mall.*Removed by 2020: Factory.*Unchanged: Park/)
})

test('unusable data is refused (the topic then falls back to text only)', () => {
  const bad = [
    ['wrong kind for the question', samples.bar, 'pie'],
    ['mismatched value count', { ...samples.bar, series: [{ name: 'x', values: [1, 2] }] }, 'bar'],
    ['negative or non-number', { ...samples.bar, series: [{ name: 'x', values: [1, -2, 3] }] }, 'bar'],
    ['not a number', { ...samples.bar, series: [{ name: 'x', values: [1, 'a', 3] }] }, 'bar'],
    ['pie that does not add up to 100', { ...samples.pie, series: [{ name: 'S', values: [50, 30, 5] }] }, 'pie'],
    ['pie with two series', { ...samples.pie, series: [samples.pie.series[0], { name: 'T', values: [1, 2, 3] }] }, 'pie'],
    ['mixed with only bars', { ...samples.mixed, series: [{ name: 'a', values: [1, 2, 3], style: 'bar' }] }, 'mixed'],
    ['process with 2 steps', { ...samples.process, labels: ['a', 'b'] }, 'process'],
    ['map with one date', { ...samples.map, labels: ['1995'] }, 'map'],
    ['map where nothing changes', { ...samples.map, places: samples.map.places.map((p) => ({ ...p, before: true, after: true })).slice(0, 1).concat(samples.map.places.slice(0, 2).map((p, i) => ({ ...p, name: 'n' + i, col: i, before: true, after: true }))) }, 'map'],
    ['map feature off the grid', { ...samples.map, places: samples.map.places.map((p, i) => (i ? p : { ...p, row: 9 })) }, 'map'],
    ['two features in one cell on the same date', { ...samples.map, places: samples.map.places.map((p) => ({ ...p, row: 1, col: 1, before: true })) }, 'map'],
    ['duplicate labels', { ...samples.bar, labels: ['2000', '2000', '2020'] }, 'bar'],
    ['garbage', 'hello', 'bar'], ['null', null, 'bar'],
  ]
  for (const [name, raw, kind] of bad) assert.equal(V.normalize(raw, kind), null, name)
})

test('a pie in % is rescaled to exactly 100 and text is cleaned', () => {
  const v = V.normalize({ ...samples.pie, series: [{ name: 'S', values: [49, 31, 21] }], title: '  Spending\n<b>x</b> ' }, 'pie')
  assert.ok(Math.abs(v.series[0].values.reduce((a, b) => a + b, 0) - 100) < 0.01)
})

let S, user
test.before(async () => { S = await boot({ AI_CALLS_PER_MIN: '1000' }); user = (await S.api('POST', '/api/auth/register', { body: { username: 'vis1', password: 'secret123' } })).body.token })
test.after(async () => { await S.stop() })

test('API: Task 1 topics come with chart data, description and chart agree; Task 2 has none', async () => {
  const seen = new Set()
  for (let i = 0; i < 24 && seen.size < 7; i++) {
    const r = await S.api('POST', '/api/generate-topic', { token: user, body: { mode: 'writing', task: 1, recent: [] } })
    assert.equal(r.status, 200); assert.equal(r.body.task, 1)
    const v = r.body.visual; assert.ok(v, 'chart data present'); seen.add(v.kind)
    assert.ok(V.KINDS.includes(v.kind))
    assert.equal(r.body.dataDescription, V.describe(v).replace(/\s+/g, ' ').trim().slice(0, 1500), 'the description is built from the chart data')
    if (v.series.length) assert.ok(v.series.every((s) => s.values.length === v.labels.length))
  }
  assert.ok(seen.size >= 5, `several kinds were produced: ${[...seen]}`)
  const t2 = await S.api('POST', '/api/generate-topic', { token: user, body: { mode: 'writing', task: 2 } })
  assert.equal(t2.body.visual, null); assert.equal(t2.body.dataDescription, '')
})

test('API: unusable chart data falls back to the text description and nothing breaks', async () => {
  await S.setMode('badvisual')
  let sawText = 0
  for (let i = 0; i < 12; i++) {
    const r = await S.api('POST', '/api/generate-topic', { token: user, body: { mode: 'writing', task: 1 } })
    assert.equal(r.status, 200)
    if (!r.body.visual) { sawText++; assert.ok(r.body.dataDescription.length >= 40) } else assert.ok(!['bar', 'pie'].includes(r.body.visual.kind), 'invalid bar/pie data never reaches the student')
  }
  assert.ok(sawText > 0, 'text-only fallback happened')
  await S.setMode('ok')
})

test('Content Bank: a pre-built Task 1 topic keeps its chart when a student receives it', async () => {
  const admin = await S.login('SRH_Hacker', 'Pass123')
  const built = await S.api('POST', '/api/bank-admin/build', { token: admin, body: { kind: 'writing', task: 1 } })
  assert.equal(built.status, 200, JSON.stringify(built.body))
  assert.ok(built.body.item.id)
  const got = await S.api('POST', '/api/generate-topic', { token: user, body: { mode: 'writing', task: 1, recent: [] } })
  assert.equal(got.status, 200); assert.ok(got.body.visual && got.body.visual.kind, 'served from the bank with its chart data')
  assert.ok(String(got.body.id).startsWith('w-'))
})

test('admin chooses chart Yes/No when building; an old topic without a chart can get one later', async () => {
  const admin = await S.login('SRH_Hacker', 'Pass123')
  const items = async () => (await S.api('GET', '/api/bank-admin', { token: admin })).body.items.filter((i) => i.kind === 'writing')
  const no = await S.api('POST', '/api/bank-admin/build', { token: admin, body: { kind: 'writing', task: 1, visual: false } })
  assert.equal(no.status, 200, JSON.stringify(no.body)); assert.equal(no.body.item.hasVisual, false, 'built without a chart')
  const yes = await S.api('POST', '/api/bank-admin/build', { token: admin, body: { kind: 'writing', task: 1, visual: true } })
  assert.equal(yes.body.item.hasVisual, true)
  const t2 = await S.api('POST', '/api/bank-admin/build', { token: admin, body: { kind: 'writing', task: 2, visual: true } })
  assert.equal(t2.body.item.hasVisual, false, 'Task 2 never has a chart')
  assert.equal((await S.api('POST', `/api/bank-admin/${t2.body.item.id}/visual`, { token: admin })).status, 400, 'only Task 1 can get a chart')
  // add a chart to the old one
  const add = await S.api('POST', `/api/bank-admin/${no.body.item.id}/visual`, { token: admin })
  assert.equal(add.status, 200, JSON.stringify(add.body)); assert.equal(add.body.item.hasVisual, true)
  assert.ok((await items()).find((i) => i.id === no.body.item.id).hasVisual)
  const again = await S.api('POST', `/api/bank-admin/${no.body.item.id}/visual`, { token: admin })
  assert.equal(again.body.already, true, 'a second click changes nothing')
  assert.equal((await S.api('POST', `/api/bank-admin/${no.body.item.id}/visual`, { token: user })).status, 403, 'admin only')
  assert.equal((await S.api('POST', '/api/bank-admin/zzzz/visual', { token: admin })).status, 400)
})

test('the "no chart" option is respected by the AI request too', async () => {
  await S.gemCtl('/__reset')
  const admin = await S.login('SRH_Hacker', 'Pass123')
  await S.api('POST', '/api/bank-admin/build', { token: admin, body: { kind: 'writing', task: 1, visual: false } })
  const calls = (await S.gemCtl('/__calls')).filter((c) => /Task 1 question/.test(c.prompt || ''))
  assert.ok(calls.length >= 1 && calls.every((c) => !/visual\.kind/.test(c.prompt)), 'the prompt did not ask for chart data (fewer tokens)')
})
