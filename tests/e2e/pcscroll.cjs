'use strict'
// Speaking screen on a PC: the character strip scrolls with arrows, mouse drag and a scrollbar; WhatsApp opens with a message ready.
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const results = []
const ok = (name, cond, extra = '') => { results.push(cond); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }
;(async () => {
  const s = await boot({ AI_CALLS_PER_MIN: '1000' }), browser = await chromium.launch()
  const A = (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token
  const page = await (await browser.newContext({ viewport: { width: 480, height: 800 } })).newPage(), errs = []
  page.on('pageerror', (e) => errs.push(String(e)))
  try {
    await s.api('PUT', '/api/admin/contact', { token: A, body: { whatsapp: '01712345678', facebook: 'fluently' } })
    await page.goto(s.base + '/login'); await page.waitForSelector('form')
    const wa0 = await page.locator('a.contact-btn.wa').getAttribute('href')
    ok('login-page WhatsApp link carries a ready message', /^https:\/\/wa\.me\/\d+\?text=Hello%20Fluently/.test(wa0 || ''), wa0)
    await page.getByRole('button', { name: /create/i }).first().click(); await page.locator('input').first().fill('pcscroll1')
    for (const el of await page.locator('input[type=password]').all()) await el.fill('secret123')
    await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')
    await page.goto(s.base + '/speaking'); await page.waitForSelector('.chars .char-card')
    const m = () => page.evaluate(() => { const e = document.querySelector('.chars'); return { l: Math.round(e.scrollLeft), over: e.scrollWidth > e.clientWidth } })
    ok('the strip is wider than the screen part, so it needs scrolling', (await m()).over)
    ok('right arrow is visible, left arrow is not at the start', (await page.getByRole('button', { name: /more characters on the right/ }).count()) === 1 && (await page.getByRole('button', { name: /characters on the left/ }).count()) === 0)
    await page.getByRole('button', { name: /more characters on the right/ }).click(); await page.waitForTimeout(700)
    ok('arrow click scrolls the strip', (await m()).l > 50, JSON.stringify(await m()))
    ok('left arrow appears after scrolling', (await page.getByRole('button', { name: /characters on the left/ }).count()) === 1)
    await page.getByRole('button', { name: /characters on the left/ }).click(); await page.waitForTimeout(800)
    ok('left arrow scrolls back', (await m()).l < 20, JSON.stringify(await m()))
    // mouse drag
    const box = await page.locator('.chars').boundingBox(), y = box.y + 20
    await page.mouse.move(box.x + box.width - 40, y); await page.mouse.down(); await page.mouse.move(box.x + box.width - 200, y, { steps: 8 }); await page.mouse.move(box.x + 40, y, { steps: 8 })
    const selBefore = await page.locator('.call svg.ch-svg').getAttribute('aria-label'); await page.mouse.up(); await page.waitForTimeout(300)
    ok('dragging with the mouse scrolls the strip', (await m()).l > 50, JSON.stringify(await m()))
    const picked = await page.evaluate(() => document.querySelector('.call svg.ch-svg')?.getAttribute('aria-label'))
    await page.screenshot({ path: '/tmp/shots/pc-speaking.png' })
    ok('a drag does not pick a character by accident', picked === selBefore)
    // clicking a card still picks it
    const cards = page.locator('.char-card'); const n = await cards.count(); const last = cards.nth(n - 1); await last.scrollIntoViewIfNeeded(); const name = await last.locator('b').innerText(); await last.click({ position: { x: 20, y: 20 } })
    ok('a plain click still picks a character', (await page.locator('.call svg.ch-svg').getAttribute('aria-label')).startsWith(name))
    ok('no runtime errors', errs.length === 0, errs.join('|'))
  } catch (e) { ok('pc scroll e2e completed', false, String(e).slice(0, 500)); await page.screenshot({ path: '/tmp/shots/pcscroll-fail.png' }).catch(() => {}) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r).length; console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
