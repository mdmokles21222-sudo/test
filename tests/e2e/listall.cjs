'use strict'
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const results = []
const ok = (name, cond, extra = '') => { results.push(cond); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }
;(async () => {
  const s = await boot({ AI_CALLS_PER_MIN: '1000', AUDIO_RENDERS_PER_5MIN: '1000' }), browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 390, height: 900 } })).newPage(), errs = []
  page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
  const A = (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token
  const items = async () => (await s.api('GET', '/api/bank-admin', { token: A })).body.items.filter((i) => i.kind === 'listening')
  try {
    await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.locator('input').first().fill('SRH_Hacker'); await page.locator('input[type=password]').first().fill('Pass123'); await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')
    await page.goto(s.base + '/admin'); await page.waitForSelector('text=Users')
    await page.getByRole('tab', { name: /Content bank/i }).click(); await page.waitForSelector('text=Build ahead')
    await page.getByRole('button', { name: /^Listening/ }).click()
    const lv = page.getByLabel('Listening level')
    ok('level selector offers All levels', (await lv.locator('option', { hasText: 'All levels' }).count()) === 1)
    await page.getByLabel('Listening situation').selectOption('travel'); await lv.selectOption('all'); await page.locator('#bank-count').selectOption('1')
    ok('admin sees "1 set = 4 exercises" and the count is called sets', (await page.getByText('1 set = 4 exercises').count()) === 1 && (await page.getByText('How many sets').count()) === 1)
    await page.locator('#bank-count').selectOption('2'); ok('2 sets = 8 exercises is explained', (await page.getByText('2 sets = 8 exercises').count()) === 1)
    await page.locator('#bank-count').selectOption('1')
    await page.getByRole('button', { name: 'Build', exact: true }).click(); await page.waitForSelector('text=/Building 1 of 4/')
    ok('progress names the set and level', (await page.getByText(/set 1, level 1/).count()) === 1)
    await page.waitForSelector('text=4 ready for students', { timeout: 60000 })
    const l = await items()
    ok('exactly four exercises were saved', l.length === 4, String(l.length))
    ok('levels 1, 2, 3 and 4, all on the chosen situation', JSON.stringify(l.map((i) => i.level).sort()) === '[1,2,3,4]' && l.every((i) => i.context === 'travel'), JSON.stringify(l.map((i) => [i.level, i.context])))
    ok('each has its own audio', l.every((i) => i.bytes > 1000) && new Set(l.map((i) => i.id)).size === 4)
    // Any situation + 1 set: the four levels still share one situation
    await page.getByLabel('Listening situation').selectOption(''); await page.getByRole('button', { name: 'Build', exact: true }).click(); for (let i = 0; i < 100 && (await items()).length < 8; i++) await page.waitForTimeout(500)
    const l2 = (await items()).filter((i) => !l.some((x) => x.id === i.id))
    ok('"Any situation" set: four exercises, one shared situation', l2.length === 4 && new Set(l2.map((i) => i.context)).size === 1, JSON.stringify(l2.map((i) => [i.level, i.context])))
    // single level still works as before
    await lv.selectOption('3'); await page.locator('#bank-count').selectOption('1'); await page.getByRole('button', { name: 'Build', exact: true }).click()
    await page.waitForFunction((n) => document.querySelectorAll('li, .card').length > 0 && true, 0)
    for (let i = 0; i < 60 && (await items()).length < 9; i++) await page.waitForTimeout(500)
    ok('single level still makes exactly one exercise', (await items()).length === 9)
    ok('no runtime errors', errs.length === 0, errs.join('|'))
    await page.screenshot({ path: '/tmp/shots/listall.png', fullPage: true })
  } catch (e) { ok('listall e2e completed', false, String(e).slice(0, 500)); await page.screenshot({ path: '/tmp/shots/listall-fail.png' }).catch(() => {}) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r).length; console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
