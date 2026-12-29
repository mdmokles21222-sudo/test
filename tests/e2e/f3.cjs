'use strict'
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const out = process.env.SHOTS || '/tmp/shots'
require('fs').mkdirSync(out, { recursive: true })
const results = []
const ok = (name, cond, extra = '') => { results.push([cond, name]); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }

;(async () => {
  const s = await boot(), browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })
  const page = await ctx.newPage(), errs = []
  page.on('pageerror', (e) => errs.push(String(e))); page.on('dialog', (d) => d.accept())
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
  const A = (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token
  const reg = await s.api('POST', '/api/auth/register', { body: { username: 'f3stud', password: 'secret123' } })
  let U = reg.body.token
  try {
    // theme / auth screen
    await page.context().clearCookies(); await page.goto(s.base + '/login'); await page.waitForSelector('form')
    ok('login screen has the new hero', (await page.locator('.auth-hero').count()) === 1 && (await page.locator('.auth-hello').innerText()).length > 3)
    await page.screenshot({ path: `${out}/f3-login.png` })
    await page.locator('input').first().fill('f3stud'); await page.locator('input[type=password]').first().fill('secret123'); await page.locator('form button[type=submit]').first().click()
    await page.waitForSelector('.nav', { timeout: 10000 })
    await page.waitForTimeout(800)
    // SECURITY PATCH: session token now rides an httpOnly cookie, so read it from Playwright's cookie jar.
    U = (await ctx.cookies()).find((c) => c.name === 'fl_token')?.value

    // 1. notification popup + chime
    await page.evaluate(() => { window.__chimes = 0 })
    const n = await s.api('POST', '/api/admin/notifications', { token: A, body: { title: 'Class tonight', body: 'Speaking practice at 9 pm.', push: false } })
    ok('admin created a notification', n.status === 200, JSON.stringify(n.body))
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.waitForSelector('.notice-pop', { timeout: 8000 })
    ok('student sees a popup with the message', (await page.locator('.notice-pop').innerText()).includes('Class tonight'))
    ok('a sound was played for the notice', (await page.evaluate(() => window.__chimes || 0)) >= 1)
    await page.screenshot({ path: `${out}/f3-popup.png` })
    await page.locator('.notice-card').first().click(); await page.waitForTimeout(500)
    ok('tapping the popup opens Messages', (await page.locator('text=Class tonight').count()) > 0)
    await page.keyboard.press('Escape'); await page.reload(); await page.waitForSelector('.nav'); await page.waitForTimeout(1500)
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(1200)
    ok('no repeat popup after reload', (await page.locator('.notice-pop').count()) === 0)

    // 3. vocabulary
    await page.goto(s.base + '/vocab'); await page.waitForSelector('text=Look up a word')
    await page.getByLabel('Word to look up').fill('responsibility'); await page.getByRole('button', { name: 'Search' }).click()
    await page.waitForSelector('text=SYNONYMS', { timeout: 8000 })
    ok('lookup shows Bangla, synonyms and examples', (await page.locator('text=BANGLA').count()) > 0 && (await page.locator('text=EXAMPLES').count()) > 0 && (await page.locator('.ex-list li').count()) >= 1)
    ok('Common words card is gone', (await page.locator('text=Common words').count()) === 0)
    await page.getByRole('button', { name: 'Save word' }).click(); await page.waitForTimeout(400)
    ok('word saved under Saved vocabulary', (await page.locator('text=Saved vocabulary (1)').count()) === 1)
    await page.screenshot({ path: `${out}/f3-vocab.png`, fullPage: true })
    await page.getByLabel('Word to look up').fill('দায়িত্ব'); await page.getByRole('button', { name: 'Search' }).click(); await page.waitForTimeout(1200)
    ok('Bangla search also returns a result', (await page.locator('text=BANGLA').count()) > 0 || (await page.locator('.err').count()) === 0)

    // celebration plays a sound
    await page.goto(s.base + '/'); await page.waitForSelector('.block-card')
    await page.evaluate(() => { window.__cheers = 0 })
    const nBlocks = await page.locator('.block-card').count()
    for (let i = 0; i < nBlocks; i++) { await page.locator('.block-card:not(.done) .b-title').first().click(); await page.waitForTimeout(300) }
    await page.waitForSelector('.celebrate', { timeout: 5000 }).catch(() => {})
    ok('finishing the day shows the celebration and plays the cheer sound', (await page.locator('.celebrate').count()) > 0 && (await page.evaluate(() => window.__cheers || 0)) >= 1)
    // undo: "Completed. Tap to undo" must clear every block, and "Mark whole day complete" must fill them all
    await page.locator('.celebrate button').first().click().catch(() => {}); await page.waitForTimeout(400)
    ok('day is complete: all blocks ticked', (await page.locator('.block-card.done').count()) === nBlocks)
    await page.getByRole('button', { name: 'Completed. Tap to undo' }).click(); await page.waitForTimeout(400)
    ok('tap to undo clears every block (none stay ticked)', (await page.locator('.block-card.done').count()) === 0 && (await page.getByRole('button', { name: 'Mark whole day complete' }).count()) === 1)
    await page.getByRole('button', { name: 'Mark whole day complete' }).click(); await page.waitForTimeout(400)
    await page.locator('.celebrate button').first().click().catch(() => {}); await page.waitForTimeout(300)
    ok('mark whole day complete ticks every block again', (await page.locator('.block-card.done').count()) === nBlocks)
    await page.getByRole('button', { name: 'Completed. Tap to undo' }).click(); await page.waitForTimeout(300)
    await page.locator('.block-card .b-title').first().click(); await page.waitForTimeout(300)
    ok('after undo a single block can be ticked on its own (day is not complete)', (await page.locator('.block-card.done').count()) === 1 && (await page.getByRole('button', { name: 'Mark whole day complete' }).count()) === 1)
    await page.locator('.block-card.done .b-title').first().click(); await page.waitForTimeout(200)

    // 7. screens keep their data
    await page.goto(s.base + '/writing'); await page.waitForSelector('text=Generate topic')
    const kw = page.getByLabel('Optional topic')
    await kw.fill('technology')
    await page.locator('.nav a[href="/reading"]').click(); await page.waitForTimeout(500)
    await page.locator('.nav a[href="/writing"]').click(); await page.waitForTimeout(500)
    ok('Writing keeps what was typed after visiting Reading', (await page.getByLabel('Optional topic').inputValue()) === 'technology')

    // 6. one graph, tap for breakdown
    await page.waitForTimeout(3500)
    const st = (await s.api('GET', '/api/planner/state', { token: U })).body.state || { start: '2026-11-01', target: 7, days: {}, sess: {}, wk: {}, lessons: [], checkpoints: [], vocab: [] }
    st.mocks = [{ L: 6, R: 6.5, W: 5.5, S: 6, o: 6, d: '2026-11-20' }, { L: 7, R: 7, W: 6, S: 6.5, o: 6.5, d: '2026-12-05' }]
    st.writing = [{ d: '2026-12-01', task: 2, overall: 5.5, words: 260 }]
    st.vocab = st.vocab || []
    const put = await s.api('PUT', '/api/planner/state', { token: U, body: { state: st } })
    ok('seeded two mocks for the graph', put.status === 200, JSON.stringify(put.body))
    await page.evaluate(() => { Object.keys(localStorage).filter((k) => k.startsWith('ielts_planner')).forEach((k) => localStorage.removeItem(k)) })
    await page.goto(s.base + '/progress')
    await page.waitForSelector('.mc-detail', { timeout: 8000 })
    ok('only one graph on Progress', (await page.locator('main svg[role=group], .page svg[role=group]').count()) === 1 && (await page.locator('svg[aria-label^="Band history"]').count()) === 0)
    ok('latest mock is shown by default', (await page.locator('.mc-detail').innerText()).includes('6.5'))
    await page.locator('.mc-pt').first().click(); await page.waitForTimeout(300)
    const det = await page.locator('.mc-detail').innerText()
    ok('tapping the first dot shows that test\'s four skills', det.includes('Overall band 6') && det.includes('Listening') && det.includes('Reading') && det.includes('Writing') && det.includes('Speaking') && /5\.5/.test(det))
    await page.screenshot({ path: `${out}/f3-graph.png`, fullPage: true })

    // 2. admin: no subscription UI
    await page.evaluate(() => localStorage.clear())
    await page.context().clearCookies(); await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.locator('input').first().fill('SRH_Hacker'); await page.locator('input[type=password]').first().fill('Pass123'); await page.locator('form button[type=submit]').first().click()
    await page.waitForSelector('.hdr', { timeout: 10000 }); await page.waitForTimeout(600)
    await page.goto(s.base + '/more'); await page.waitForSelector('text=Settings'); await page.waitForTimeout(400)
    ok('admin has the notification bell', (await page.locator('button[aria-label^="Notifications"]').count()) === 1)
    ok('admin sees no Subscription row', (await page.locator('text=Subscription').count()) === 0)
    await page.goto(s.base + '/subscribe'); await page.waitForTimeout(700)
    ok('admin is redirected away from /subscribe', new URL(page.url()).pathname !== '/subscribe')

    // 8. admin import UI
    await page.goto(s.base + '/admin'); await page.waitForSelector('text=Users')
    await page.getByRole('tab', { name: 'Mock tests' }).click(); await page.waitForSelector('text=Import a mock test')
    await page.getByRole('button', { name: 'Open' }).click()
    await page.getByLabel('Mock test text').fill('this is not a mock test'); await page.getByRole('button', { name: 'Import', exact: true }).click()
    await page.waitForSelector('text=Please fix this and try again', { timeout: 6000 })
    ok('bad import shows plain-language problems', (await page.locator('[role=alert] li').count()) >= 1)
    const text = await (await fetch(s.base + '/api/mock-admin/template', { headers: { Authorization: 'Bearer ' + A } })).text()
    ok('template downloads as text', text.length > 200)
    await page.getByLabel('Mock test text').fill(text); await page.getByLabel('Imported mock title').fill('My imported mock')
    await page.getByRole('button', { name: 'Import', exact: true }).click()
    await page.waitForSelector('text=My imported mock', { timeout: 8000 })
    ok('template imports and the mock appears in the list', (await page.locator('text=My imported mock').count()) >= 1)
    await page.screenshot({ path: `${out}/f3-import.png`, fullPage: true })

    // tab bar: all tabs reachable on a wide screen, and on a narrow one the wheel scrolls it
    await page.setViewportSize({ width: 1200, height: 800 }); await page.waitForTimeout(300)
    const wide = await page.evaluate(() => { const e = document.querySelector('.admin-tabs'); const st = getComputedStyle(e); return st.flexWrap === 'nowrap' && st.overflowX === 'auto' })
    ok('wide screen: admin tabs stay on one line and scroll sideways (no wrapping)', wide)
    await page.setViewportSize({ width: 420, height: 800 }); await page.waitForTimeout(300)
    const before = await page.evaluate(() => { const e = document.querySelector('.admin-tabs'); return [e.scrollWidth > e.clientWidth, e.scrollLeft] })
    await page.locator('.admin-tabs').hover(); await page.mouse.wheel(0, 300); await page.waitForTimeout(300)
    const after = await page.evaluate(() => document.querySelector('.admin-tabs').scrollLeft)
    ok('narrow screen: the mouse wheel scrolls the tab bar sideways', before[0] === true && after > before[1])
    await page.setViewportSize({ width: 390, height: 780 })

    // content bank: admin builds ahead, student gets it from stock
    await page.getByRole('tab', { name: 'Content bank' }).click(); await page.waitForSelector('text=Build ahead')
    ok('bank: no duplicate Reading/Listening/Writing lists (one stock card, counts on the buttons)', (await page.locator('h2', { hasText: /in stock$/ }).count()) === 1 && (await page.locator('.seg button').allInnerTexts()).join('|').match(/Reading \(\d+\)\|Listening \(\d+\)\|Writing topics \(\d+\)/) !== null, (await page.locator('.seg button').allInnerTexts()).join('|'))
    await page.getByLabel('Reading topic').selectOption('science'); await page.locator('#bank-count').selectOption('1')
    await page.getByRole('button', { name: 'Build', exact: true }).click()
    await page.waitForSelector('text=Remove', { timeout: 15000 })
    ok('bank: a built reading passage appears in stock', (await page.locator('text=Reading in stock').count()) === 1 && (await page.locator('.tag', { hasText: /^1$/ }).count()) >= 1)
    await page.screenshot({ path: `${out}/f3-bank.png`, fullPage: true })
    await page.getByRole('button', { name: 'Remove' }).first().click(); await page.getByRole('button', { name: 'Delete', exact: true }).click()
    await page.waitForSelector('text=Nothing yet', { timeout: 5000 })
    ok('bank: removing an item works', true)

    // 5. system check only on demand
    await page.getByRole('tab', { name: 'Settings' }).click(); await page.waitForSelector('text=System check')
    ok('system check is quiet until asked', (await page.locator('text=Data folder is writable').count()) === 0 && (await page.getByRole('button', { name: 'Run check' }).count()) === 1)
    await page.getByRole('button', { name: 'Run check' }).click(); await page.waitForSelector('.sc-row', { timeout: 8000 })
    ok('system check shows green/red lights with a one-line summary', (await page.locator('.sc-row .light').count()) >= 9 && (await page.locator('.sc-row', { hasText: 'WebSocket' }).locator('.light.ok').count()) === 1 && (await page.locator('.sc-sum').count()) === 1 && (await page.locator('.light.ok').count()) >= 1)
    ok('a failing check shows its hint, a passing one does not', (await page.locator('.sc-row:has(.light.bad) .sc-hint').count()) === (await page.locator('.sc-row .light.bad').count()) && (await page.locator('.sc-row:has(.light.ok) .sc-hint').count()) === 0)
    await page.waitForTimeout(500); await page.screenshot({ path: `${out}/f3-syscheck.png`, fullPage: true })
    ok('no runtime errors', errs.length === 0, errs.join(' | ').slice(0, 500))
  } catch (e) { ok('f3 run completed', false, String(e).slice(0, 800)); await page.screenshot({ path: `${out}/f3-fail.png` }).catch(() => {}) }
  await browser.close(); await s.stop()
  const f = results.filter((r) => !r[0]).length
  console.log(`\n${results.length - f}/${results.length} passed`); process.exit(f ? 1 : 0)
})()
