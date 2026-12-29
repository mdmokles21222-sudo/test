// Promotional offer, coupon and banner placement rules. Run with: node --test tests/
const test = require('node:test'), assert = require('node:assert')
const { boot } = require('./helpers/boot.cjs')

let S, admin, user
test.before(async () => {
  S = await boot()
  admin = await S.login('SRH_Hacker', 'Pass123')
  user = (await S.api('POST', '/api/auth/register', { body: { username: 'promo1', password: 'secret123' } })).body.token
})
test.after(() => S.stop())

const as = (token, method, path, body) => S.api(method, path, { token, body })
const A = (m, p, b) => as(admin, m, p, b)
const pub = async () => (await S.api('GET', '/api/public/offer')).body
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const base = () => ({ enabled: true, title: 'Sale', end: Date.now() + 3600e3, showHome: true, showAccount: true })
const set = (patch) => A('POST', '/api/offers-admin/offer', { ...base(), ...patch })

test('only an admin can read or change the offer', async () => {
  for (const t of [undefined, user]) {
    assert.ok([401, 403].includes((await as(t, 'GET', '/api/offers-admin/offer')).status))
    assert.ok([401, 403].includes((await as(t, 'POST', '/api/offers-admin/offer', base())).status))
  }
})

test('the two visibility switches and the global switch are independent', async () => {
  for (const [showHome, showAccount] of [[true, true], [true, false], [false, true]]) {
    assert.equal((await set({ showHome, showAccount })).status, 200)
    const o = (await pub()).offer
    assert.deepEqual([o.showHome, o.showAccount], [showHome, showAccount])
  }
  await set({ showHome: false, showAccount: false })
  assert.equal((await pub()).offer, null, 'both off: nowhere')
  await set({ enabled: false })
  assert.equal((await pub()).offer, null, 'global off wins over both switches')
})

test('a scheduled offer starts by itself and ends by itself', async () => {
  const start = Date.now() + 1200
  assert.equal((await set({ start, end: start + 1500 })).status, 200)
  const before = await pub()
  assert.equal(before.offer, null)
  assert.equal(before.next, start)
  await wait(1400)
  assert.equal((await pub()).offer.title, 'Sale')
  await wait(1700)
  assert.equal((await pub()).offer, null)
})

test('bad input is refused', async () => {
  const bad = [
    { end: Date.now() - 1 }, { end: 0 }, { start: Date.now() + 5e6, end: Date.now() + 4e6 },
    { ctaOn: true }, { ctaOn: true, ctaUrl: 'javascript:alert(1)' }, { ctaUrl: '//evil.example' }, { ctaUrl: 'http://plain.example' },
    { couponOn: true }, { couponOn: true, code: 'NOTREAL1' },
  ]
  for (const b of bad) assert.equal((await set(b)).status, 400, JSON.stringify(b))
})

test('a Fluently coupon sets the discount, ends with the offer, and is not advertised when unusable', async () => {
  await A('POST', '/api/offers-admin/promos', { code: 'STUDY20', percent: 20 })
  const end = Date.now() + 3600e3
  assert.equal((await set({ couponOn: true, code: 'study20', end })).status, 200)
  const o = (await pub()).offer
  assert.deepEqual([o.code, o.percent, o.discount], ['STUDY20', 20, '20% off'])
  const row = async () => (await A('GET', '/api/offers-admin/promos')).body.promos.find((p) => p.code === 'STUDY20')
  assert.equal(Date.parse((await row()).expires), end)
  await A('POST', '/api/offers-admin/promos', { ...(await row()), active: 'no' })
  assert.equal((await pub()).offer, null, 'code turned off: the offer is hidden')
  assert.equal(Date.parse((await row()).expires), end, 'turning the code off keeps its end time')
  await A('POST', '/api/offers-admin/promos', { ...(await row()), active: 'yes' })
  await set({ enabled: false, couponOn: true, code: 'STUDY20', end })
  assert.equal((await row()).expires, '', 'switching the offer off early frees the code')
})

test('a code for another website is shown without a discount at checkout; a switched-off coupon is not sent', async () => {
  await set({ couponOn: true, code: 'PARTNER5', external: true })
  let o = (await pub()).offer
  assert.deepEqual([o.code, o.percent], ['PARTNER5', 0])
  await set({ couponOn: false, code: 'PARTNER5', ctaOn: false, ctaUrl: '/signup' })
  o = (await pub()).offer
  assert.deepEqual([o.code, o.cta], ['', null])
})

test('the public data has no payment numbers, usernames or targeted banners', async () => {
  const png = 'data:image/png;base64,iVBORw0KGgo='
  const add = (b) => A('POST', '/api/offers-admin/banners', b)
  await add({ title: 'public', image: png, showHome: true, showAccount: false })
  await add({ title: 'secret', text: 'x', users: 'promo1', showAccount: true })
  assert.equal((await add({ title: 't', users: 'promo1', showHome: true })).status, 400)
  const home = (await S.api('GET', '/api/public/home')).body
  assert.deepEqual(home.banners.map((b) => b.title), ['public'])
  assert.doesNotMatch(JSON.stringify(home), /bkash|nagad|promo1|data:image/i)
  const img = await fetch(S.base + home.banners[0].image)
  assert.equal(img.status, 200)
  assert.equal(img.headers.get('content-type'), 'image/png')
  const id = home.banners[0].id
  await A('PATCH', `/api/offers-admin/banners/${id}`, { showHome: false })
  assert.equal((await fetch(`${S.base}/api/public/banner-image/${id}`)).status, 404, 'hidden banners keep their image private')
})
