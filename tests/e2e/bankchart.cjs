'use strict'
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const results = []
const ok = (name, cond, extra = '') => { results.push(cond); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }
;(async () => {
  const s = await boot({ AI_CALLS_PER_MIN: '1000' }), browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 420, height: 900 } })).newPage(), errs = []
  page.on('pageerror', (e) => errs.push(String(e)))
  const A = (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token
  const items = async () => (await s.api('GET', '/api/bank-admin', { token: A })).body.items.filter((i) => i.kind === 'writing')
  try {
    await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.locator('input').first().fill('SRH_Hacker'); await page.locator('input[type=password]').first().fill('Pass123'); await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')
    await page.goto(s.base + '/admin'); await page.waitForSelector('text=Users')
    await page.getByRole('tab', { name: /Content bank/i }).click(); await page.waitForSelector('text=Build ahead')
    await page.getByRole('button', { name: /^Writing/ }).click()
    ok('chart option is hidden for Task 2', await (async () => { await page.getByLabel('Writing task').selectOption('2'); return (await page.getByLabel('Make a chart or diagram').count()) === 0 })())
    await page.getByLabel('Writing task').selectOption('1')
    ok('chart option (Yes/No) is shown for Task 1, default Yes', (await page.getByLabel('Make a chart or diagram').inputValue()) === 'yes')
    await page.locator('#bank-count').selectOption('2'); await page.getByLabel('Make a chart or diagram').selectOption('no')
    await page.getByRole('button', { name: 'Build', exact: true }).click(); for (let i = 0; i < 60 && (await items()).length < 2; i++) await page.waitForTimeout(300)
    await page.waitForSelector('text=/2 ready for students/')
    let it = await items(); ok('"No" builds Task 1 topics without a chart', it.length === 2 && it.every((i) => i.task === 1 && !i.hasVisual), JSON.stringify(it))
    ok('they are marked "no chart" and offer Add chart', (await page.getByText('· no chart').count()) === 2 && (await page.getByRole('button', { name: 'Add chart', exact: true }).count()) === 2)
    await page.getByRole('button', { name: 'Add chart', exact: true }).first().click(); await page.waitForSelector('text=Chart added')
    it = await items(); ok('one old topic got its chart', it.filter((i) => i.hasVisual).length === 1)
    ok('bulk button counts the remaining topics', (await page.getByRole('button', { name: 'Add charts to all 1' }).count()) === 1)
    await page.locator('#bank-count').selectOption('1'); await page.getByLabel('Make a chart or diagram').selectOption('yes')
    await page.getByRole('button', { name: 'Build', exact: true }).click(); for (let i = 0; i < 60 && (await items()).length < 3; i++) await page.waitForTimeout(300)
    ok('"Yes" builds a topic with a chart', (await items()).filter((i) => i.hasVisual).length === 2)
    await page.getByRole('button', { name: 'Add charts to all 1' }).click(); await page.waitForSelector('text=/now have a chart/')
    ok('Add charts to all finishes the rest', (await items()).every((i) => i.hasVisual) && (await page.getByRole('button', { name: /Add chart/ }).count()) === 0)
    await page.screenshot({ path: '/tmp/shots/bankchart.png', fullPage: true })
    ok('no runtime errors', errs.length === 0, errs.join('|'))
  } catch (e) { ok('bankchart e2e completed', false, String(e).slice(0, 500)); await page.screenshot({ path: '/tmp/shots/bankchart-fail.png' }).catch(() => {}) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r).length; console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
