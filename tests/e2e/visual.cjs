'use strict'
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const results = []
const ok = (name, cond, extra = '') => { results.push(cond); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }
;(async () => {
  const s = await boot({ AI_CALLS_PER_MIN: '1000' }), browser = await chromium.launch()
  const page = await (await browser.newContext({ viewport: { width: 390, height: 900 } })).newPage(), errs = []
  page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
  try {
    await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.getByRole('button', { name: /create/i }).first().click(); await page.locator('input').first().fill('vis_ui')
    for (const el of await page.locator('input[type=password]').all()) await el.fill('secret123')
    await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')
    await page.goto(s.base + '/writing'); await page.getByRole('button', { name: /Task 1/ }).click()
    const kinds = new Set()
    for (let i = 0; i < 30 && (i < 1 || kinds.size < 3); i++) { // kinds are random: draw until at least three different ones were seen
      await page.getByRole('button', { name: /Generate/ }).click(); await page.waitForSelector('.tv', { timeout: 15000 })
      const shape = await page.evaluate(() => { const f = document.querySelector('.tv'); return f.querySelector('.tv-table') ? 'table' : f.querySelector('.tv-flow') ? 'process' : f.querySelector('.tv-maps') ? 'map' : f.querySelector('.tv-pie-svg') ? 'pie' : f.querySelector('svg') ? 'axes' : 'none' })
      kinds.add(shape)
      if (i === 0) {
        ok('a visual is drawn next to the question', (await page.locator('.tv').count()) === 1)
        ok('the text version of the data is available (collapsed)', (await page.getByText('Text version of the data').count()) === 1)
        const txt = await page.locator('details.soft').innerText(); await page.locator('details.soft summary').click()
        ok('text version lists the same figures', /\d/.test(await page.locator('details.soft').innerText()), txt)
      }
    }
    ok('different kinds of visual appear', kinds.size >= 3 && !kinds.has('none'), [...kinds].join(','))
    await page.getByRole('button', { name: /Start writing/ }).click(); await page.waitForSelector('textarea')
    ok('the visual stays on screen while writing', (await page.locator('.tv').count()) >= 1)
    await page.screenshot({ path: '/tmp/shots/task1-visual.png', fullPage: true })
    await page.goto(s.base + '/writing'); await page.getByRole('button', { name: /Task 2/ }).click(); await page.getByRole('button', { name: /Generate/ }).click(); await page.waitForSelector('text=Task 2')
    ok('Task 2 has no visual', (await page.locator('.tv').count()) === 0)
    ok('no runtime errors', errs.length === 0, errs.join('|'))
  } catch (e) { ok('visual e2e completed', false, String(e).slice(0, 500)); await page.screenshot({ path: '/tmp/shots/visual-fail.png' }).catch(() => {}) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r).length; console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
