'use strict'
// Billing ON / OFF: the server itself must stop showing and accepting payments when billing is OFF and must not lock students out.
const test = require('node:test')
const assert = require('node:assert/strict')
const { boot } = require('./helpers/boot.cjs')

let S, admin, student, locked
const A = (m, p, body) => S.api(m, p, { token: admin, body })
const setBilling = async (enabled) => { const cur = (await A('GET', '/api/admin/billing')).body.billing; const r = await A('PUT', '/api/admin/billing', { ...cur, enabled, bkash: { number: '01812345678' } }); assert.equal(r.status, 200); return r }
const pay = (t, trxId) => S.api('POST', '/api/billing/pay', { token: t, body: { planId: 'monthly', method: 'bkash', trxId, senderNumber: '01712345678', note: 'test' } })

test.before(async () => {
  S = await boot({ AI_CALLS_PER_MIN: '1000' })
  admin = await S.login('SRH_Hacker', 'Pass123')
  student = (await S.api('POST', '/api/auth/register', { body: { username: 'bill1', password: 'secret123' } })).body.token
  await S.api('POST', '/api/auth/register', { body: { username: 'bill2', password: 'secret123' } })
  S.sheet.users.get('bill2').trialEndsAt = '2020-01-01T00:00:00Z' // trial over: locked while billing is ON
  locked = await S.login('bill2', 'secret123')
})
test.after(async () => { await S.stop() })

test('billing ON: plans and payment details are shown, payments work, an expired trial is locked', async () => {
  await setBilling(true)
  const st = (await S.api('GET', '/api/billing/status', { token: student })).body
  assert.equal(st.billingEnabled, true); assert.ok(st.plans.length > 0); assert.ok(st.methods.length > 0)
  assert.equal((await pay(student, 'TRXBILL001')).status, 200)
  assert.equal((await S.api('GET', '/api/billing/payments', { token: student })).body.payments.length, 1)
  const ls = (await S.api('GET', '/api/billing/status', { token: locked })).body
  assert.equal(ls.hasAccess, false); assert.equal(ls.status, 'locked')
  for (const [m, p] of [['POST', '/api/writing-eval'], ['GET', '/api/live-voices']]) assert.equal((await S.api(m, p, { token: locked, body: m === 'POST' ? {} : undefined })).status, 402, p)
})

test('billing OFF: no plans, methods or instructions; payments refused; locked students get full access', async () => {
  await setBilling(false)
  const st = (await S.api('GET', '/api/billing/status', { token: student })).body
  assert.equal(st.billingEnabled, false); assert.equal(st.hasAccess, true); assert.equal(st.status, 'free')
  assert.deepEqual(st.plans, []); assert.deepEqual(st.methods, []); assert.equal(st.instructions, '')
  assert.ok(!JSON.stringify(st).includes('01812345678'), 'no payment number leaks')
  const r = await pay(student, 'TRXBILL002')
  assert.equal(r.status, 403); assert.equal(r.body.code, 'billing_off')
  assert.deepEqual((await S.api('GET', '/api/billing/payments', { token: student })).body.payments, [])
  // the student whose trial had ended is not blocked any more
  const ls = (await S.api('GET', '/api/billing/status', { token: locked })).body
  assert.equal(ls.hasAccess, true)
  assert.equal((await S.api('GET', '/api/live-voices', { token: locked })).status, 200)
  assert.notEqual((await S.api('POST', '/api/writing-eval', { token: locked, body: {} })).status, 402)
  assert.equal((await S.api('GET', '/api/billing/status')).status, 401, 'still needs login')
  // the admin still sees everything in the admin panel
  assert.ok((await A('GET', '/api/admin/billing')).body.billing.plans.length > 0)
})

test('billing back ON: everything works again and earlier data is intact', async () => {
  await setBilling(true)
  const st = (await S.api('GET', '/api/billing/status', { token: student })).body
  assert.ok(st.plans.length > 0 && st.methods.length > 0)
  assert.equal((await pay(student, 'TRXBILL003')).status, 200)
  assert.equal((await S.api('GET', '/api/billing/payments', { token: student })).body.payments.length, 2, 'the payment made before is still there')
  assert.equal((await S.api('GET', '/api/billing/status', { token: locked })).body.hasAccess, false)
  assert.equal((await S.api('GET', '/api/live-voices', { token: locked })).status, 402)
})
