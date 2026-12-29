'use strict'
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const results = []
const ok = (name, cond, extra = '') => { results.push(cond); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }
;(async () => {
  const s = await boot({ AI_CALLS_PER_MIN: '1000' }), browser = await chromium.launch()
  const A = (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token
  const setBilling = async (enabled) => { const cur = (await s.api('GET', '/api/admin/billing', { token: A })).body.billing; await s.api('PUT', '/api/admin/billing', { token: A, body: { ...cur, enabled, bkash: { number: '01812345678' } } }) }
  await s.api('POST', '/api/auth/register', { body: { username: 'ui1', password: 'secret123' } })
  await s.api('POST', '/api/auth/register', { body: { username: 'ui2', password: 'secret123' } })
  s.sheet.users.get('ui2').trialEndsAt = '2020-01-01T00:00:00Z'
  const login = async (u) => { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 } }); const page = await ctx.newPage(); page.on('pageerror', (e) => errs.push(String(e))); await page.goto(s.base + '/login'); await page.waitForSelector('form'); await page.locator('input').first().fill(u); await page.locator('input[type=password]').first().fill('secret123'); await page.locator('form button[type=submit]').first().click(); return page }
  const errs = []
  try {
    await setBilling(true)
    let p = await login('ui1'); await p.waitForSelector('nav.nav')
    await p.goto(s.base + '/more'); await p.waitForSelector('text=Study strategy')
    ok('ON: More lists Subscription', (await p.getByText('Plan and payments').count()) === 1)
    await p.goto(s.base + '/subscribe'); await p.waitForSelector('text=Choose a plan')
    ok('ON: subscription page shows plans and payment steps', (await p.getByText('Transaction ID').count()) > 0)
    // locked student sees only the subscription page
    const pl = await login('ui2'); await pl.waitForSelector('text=Your access has ended')
    ok('ON: expired trial is sent to the subscription page', true)
    await setBilling(false)
    await pl.reload(); await pl.waitForSelector('nav.nav', { timeout: 10000 })
    ok('OFF: the locked student now gets the normal app (nav visible)', true)
    ok('OFF: no subscription redirect for them', !(await pl.url()).includes('/subscribe') || (await pl.getByText('Everything is open for you').count()) > 0)
    await p.goto(s.base + '/more'); await p.waitForSelector('text=Study strategy')
    ok('OFF: Subscription entry is gone from More', (await p.getByText('Plan and payments').count()) === 0)
    ok('OFF: positive message shown on More', (await p.getByText('Everything is open for you').count()) === 1 && (await p.getByText('All lessons and practice are free to use right now. Enjoy learning!').count()) === 1)
    ok('OFF: the old wording is gone', (await p.getByText(/all set|Full learning access/i).count()) === 0)
    await p.goto(s.base + '/subscribe'); await p.waitForSelector('text=Everything is open for you')
    const txt = await p.locator('main').innerText()
    ok('OFF: /subscribe shows the message, no plans, no payment form or numbers', !/Choose a plan|Transaction ID|Send for approval|01812345678|bKash/i.test(txt), txt.slice(0, 200))
    ok('OFF: learning screens still open', await (async () => { await p.goto(s.base + '/writing'); await p.waitForSelector('nav.nav'); return (await p.getByText('Choose a plan').count()) === 0 && !(await p.url()).includes('subscribe') })())
    await setBilling(true)
    await p.goto(s.base + '/subscribe'); await p.waitForSelector('text=Choose a plan')
    ok('back ON: subscription page works again', true)
    ok('no runtime errors', errs.length === 0, errs.join('|'))
  } catch (e) { ok('billing e2e completed', false, String(e).slice(0, 500)) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r).length; console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
