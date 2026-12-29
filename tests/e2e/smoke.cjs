'use strict'
// Browser smoke test: boots the real server (temp copy, fake Gemini/Sheet) and drives the new UI on a phone-sized viewport.
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const out = process.env.SHOTS || '/tmp/shots'
require('fs').mkdirSync(out, { recursive: true })
const results = []
const ok = (name, cond, extra = '') => { results.push([cond, name]); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }

;(async () => {
  const s = await boot()
  const browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  const page = await ctx.newPage()
  const errs = []
  page.on('pageerror', (e) => errs.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
  try {
    await page.goto(s.base + '/login')
    await page.waitForSelector('form, .auth', { timeout: 8000 })
    await page.screenshot({ path: `${out}/01-auth.png` })
    ok('auth screen shows', true)
    // register
    const tab = page.getByRole('button', { name: /create|register|sign up/i }).first()
    if (await tab.count()) await tab.click().catch(() => {})
    await page.locator('input').first().fill('student1')
    for (const el of await page.locator('input[type=password]').all()) await el.fill('secret123')
    await page.locator('form button[type=submit]').first().click()
    await page.waitForSelector('nav.nav', { timeout: 10000 })
    ok('registered and landed in app with bottom nav', true)
    ok('6 bottom tabs (Writing, Reading, Listening, Speaking, Mock, Progress)', (await page.locator('nav.nav a').count()) === 6)
    await page.screenshot({ path: `${out}/02-today.png` })
    // tick first task
    const ticks = page.locator('.tick')
    ok('today has tasks', (await ticks.count()) >= 3)
    await ticks.first().click(); await page.waitForTimeout(150)
    await page.screenshot({ path: `${out}/03-ticked.png` })
    for (const [to, label] of [['/progress', 'progress'], ['/speaking', 'speaking'], ['/writing', 'writing'], ['/more', 'more'], ['/roadmap', 'roadmap'], ['/lessons', 'lessons'], ['/vocab', 'vocab'], ['/journal', 'journal'], ['/resources', 'resources'], ['/strategy', 'strategy'], ['/subscribe', 'subscribe']]) {
      await page.goto(s.base + to); await page.waitForSelector('.page h1', { timeout: 8000 }).catch(() => {})
      await page.waitForTimeout(250)
      ok(`${label} renders`, (await page.locator('.page h1').count()) > 0)
      await page.screenshot({ path: `${out}/page-${label}.png` })
    }
    // progress persisted to the (fake) sheet
    await page.goto(s.base + '/'); await page.waitForTimeout(3500)
    // SECURITY PATCH: the session token is an httpOnly cookie now, unreadable from page JS - Playwright's
    // context-level cookie jar can still read it (the real browser never could), which is what a test needs.
    const tok = (await ctx.cookies()).find((c) => c.name === 'fl_token')?.value
    const st = await s.api('GET', '/api/planner/state', { token: tok })
    ok('progress saved to cloud after tick', st.status === 200 && st.body && st.body.state && Object.keys(st.body.state.sess || {}).length > 0, JSON.stringify(st.body).slice(0, 200))
    // install button appears when the browser offers installation
    await page.goto(s.base + '/more'); await page.waitForSelector('text=Settings')
    await page.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__installed = true; return Promise.resolve() }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e) })
    await page.getByText('Install the app').click(); ok('install button prompts the browser install', await page.evaluate(() => window.__installed === true))
    // dark mode
    await page.goto(s.base + '/more'); await page.getByRole('button', { name: 'Dark', exact: true }).click(); await page.waitForTimeout(300)
    ok('dark mode applies', await page.evaluate(() => document.documentElement.classList.contains('dark')))
    await page.screenshot({ path: `${out}/04-dark.png` })
    // old admin panel is gone
    const r = await page.goto(s.base + '/admin?legacy=1'); ok('old admin panel removed (?legacy=1 shows the normal app)', !(await r.text()).includes('index-B2S9Pgg6.js'))
    // sw cache name
    ok('sw bumped', (await (await fetch(s.base + '/sw.js')).text()).includes('srh-shell-v18'))
    // horizontal overflow check on today
    await page.goto(s.base + '/'); await page.waitForSelector('nav.nav')
    ok('no horizontal scroll on phone', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    ok('no runtime errors', errs.length === 0, errs.join(' | ').slice(0, 400))
  } catch (e) { ok('smoke run completed', false, String(e).slice(0, 500)); await page.screenshot({ path: `${out}/zz-fail.png` }).catch(() => {}) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r[0]).length
  console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
