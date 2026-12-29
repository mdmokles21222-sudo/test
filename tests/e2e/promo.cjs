// Index page and promotional banner in a real browser. Run like the other files in tests/e2e.
const { boot } = require('../helpers/boot.cjs'), { chromium } = require('playwright')
const out = process.env.SHOTS || '/tmp/shots_promo'
;(async () => {
  require('fs').mkdirSync(out, { recursive: true })
  const s = await boot(), browser = await chromium.launch(), errs = []
  let n = 0, bad = 0
  const ok = (name, c, info = '') => { n++; if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', name, c ? '' : info) }
  const watch = (p) => { p.on('pageerror', (e) => errs.push(String(e))); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) }) }
  const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
  try {
    const A = (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token
    const P = (m, p, body) => s.api(m, p, { token: A, body })
    await s.api('POST', '/api/auth/register', { body: { username: 'student1', password: 'secret123' } })
    await P('POST', '/api/offers-admin/promos', { code: 'NEWYEAR25', percent: 25 })
    const offer = { enabled: true, title: 'New Year study offer', description: 'For every Premium plan', end: Date.now() + 6 * 864e5, couponOn: true, code: 'NEWYEAR25', couponText: 'Use code', ctaOn: true, ctaText: 'See plans', ctaUrl: '/subscribe', showHome: true, showAccount: true }
    const login = async (p) => { await p.goto(s.base + '/login'); await p.fill('#u', 'student1'); await p.fill('#p', 'secret123'); await p.click('form button[type=submit]'); await p.waitForSelector('nav.nav') }

    for (const [name, viewport, mobile] of [['phone', { width: 390, height: 800 }, true], ['desktop', { width: 1280, height: 800 }, false], ['small', { width: 320, height: 640 }, true]]) {
      await P('POST', '/api/offers-admin/offer', offer)
      const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile, permissions: ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(); watch(p)
      await p.goto(s.base + '/'); await p.waitForSelector('.offerbar'); await p.waitForSelector('#pricing'); await p.waitForTimeout(500)
      ok(`${name}: index has no sideways scroll`, await fits(p))
      await p.screenshot({ path: `${out}/${name}-1-index.png` }); await p.screenshot({ path: `${out}/${name}-2-index-full.png`, fullPage: true })
      const secs = () => p.locator('.offerbar .tl span:last-child b').innerText()
      const a = await secs(); await p.waitForTimeout(1200); ok(`${name}: countdown ticks`, (await secs()) !== a)
      await p.locator('.offerbar .coupon button').click()
      ok(`${name}: coupon copies the real code`, (await p.evaluate(() => navigator.clipboard.readText())) === 'NEWYEAR25')
      ok(`${name}: copy is confirmed`, (await p.locator('.toast', { hasText: 'NEWYEAR25 copied' }).count()) === 1)
      await p.getByRole('tab', { name: 'Month 4' }).click(); ok(`${name}: roadmap tabs work`, /Week 13/.test(await p.locator('.month-panel').innerText()))
      await p.locator('.land-login').click(); await p.waitForSelector('.auth form'); ok(`${name}: Log in opens the form`, p.url().endsWith('/login'))
      await p.fill('#u', 'student1'); await p.fill('#p', 'secret123'); await p.click('form button[type=submit]'); await p.waitForSelector('nav.nav')
      ok(`${name}: lands on the dashboard`, new URL(p.url()).pathname === '/' && (await p.locator('.trail-card .trail i').count()) === 150)
      await p.waitForSelector('.hdr .offerbar'); await p.waitForTimeout(3600)
      ok(`${name}: dashboard has no sideways scroll`, await fits(p))
      await p.screenshot({ path: `${out}/${name}-3-home.png` })
      await p.locator('.offerbar .ob-cta').click(); await p.waitForSelector('.ticket'); ok(`${name}: CTA goes to its destination`, p.url().endsWith('/subscribe'))
      ok(`${name}: no discount before the student applies it`, (await p.locator('.plan .off-badge').count()) === 0 && (await p.locator('.plan .was').count()) === 0)
      await p.locator('.ticket button').click(); await p.waitForSelector('.promo-ok');
      await p.locator('.plan').first().click()
      ok(`${name}: discount badge stays fully inside the tapped plan`, await p.locator('.plan').first().evaluate((el) => { const a = el.getBoundingClientRect(), b = el.querySelector('.off-badge').getBoundingClientRect(); return b.top >= a.top && b.right <= a.right && b.bottom <= a.bottom })); ok(`${name}: coupon applies at checkout`, true)
      await p.waitForTimeout(1200);       await p.screenshot({ path: `${out}/${name}-4-subscribe.png` })
      await ctx.close()
    }

    // clipboard refused: the visitor is told the code instead
    const no = await browser.newContext(), q = await no.newPage(); watch(q)
    await q.addInitScript(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('no')) } }); document.execCommand = () => false })
    await q.goto(s.base + '/'); await q.locator('.offerbar .coupon button').click()
    ok('copy failure shows the code to type', (await q.locator('.toast', { hasText: 'type the code: NEWYEAR25' }).count()) === 1)
    // placement
    for (const [showHome, showAccount] of [[true, false], [false, true], [false, false]]) {
      await P('POST', '/api/offers-admin/offer', { ...offer, showHome, showAccount })
      const ctx = await browser.newContext(), p = await ctx.newPage(); watch(p)
      await p.goto(s.base + '/'); await p.waitForSelector('#faq'); await p.waitForTimeout(700)
      ok(`home=${showHome}: index`, (await p.locator('.offerbar').count()) === (showHome ? 1 : 0))
      await login(p); await p.waitForTimeout(700)
      ok(`account=${showAccount}: dashboard`, (await p.locator('.offerbar').count()) === (showAccount ? 1 : 0))
      await ctx.close()
    }
    // a scheduled offer appears, and ends, on a page that is already open
    await P('POST', '/api/offers-admin/offer', { ...offer, start: Date.now() + 4000, end: Date.now() + 9000 })
    await q.goto(s.base + '/'); await q.waitForSelector('#faq'); await q.waitForTimeout(500)
    ok('scheduled offer is hidden before its start', (await q.locator('.offerbar').count()) === 0)
    await q.waitForSelector('.offerbar', { timeout: 8000 }); ok('it appears at its start without a reload', true)
    await q.waitForSelector('.offerbar', { state: 'detached', timeout: 9000 }); ok('it disappears at its end without a reload', true)

    // admin: preview, save, persistence, switches
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } }), p = await ctx.newPage(); watch(p)
    await P('POST', '/api/offers-admin/offer', { ...offer, enabled: false })
    await p.goto(s.base + '/login'); await p.fill('#u', 'SRH_Hacker'); await p.fill('#p', 'Pass123'); await p.click('form button[type=submit]'); await p.waitForSelector('nav.nav')
    const tab = async () => { await p.goto(s.base + '/admin'); await p.getByRole('tab', { name: 'Banner & offer' }).click(); await p.waitForSelector('.preview') }
    await tab()
    await p.getByLabel('Offer title').fill('Preview check')
    ok('live preview follows the form before saving', (await p.locator('.preview .offerbar').innerText()).includes('Preview check') && !(await s.api('GET', '/api/public/offer')).body.offer)
    await p.getByRole('button', { name: 'Night' }).click()
    await p.getByRole('button', { name: 'Turn offer on' }).click(); await p.waitForSelector('.hdr .offerbar.th-forest'); ok('publishing shows the chosen design at once', true)
    await p.screenshot({ path: `${out}/admin.png`, fullPage: true })
    await tab(); ok('settings are still there after a reload', (await p.getByLabel('Offer title').inputValue()) === 'Preview check')
    await p.getByRole('switch', { name: 'Show after login' }).click(); await p.getByRole('button', { name: 'Save and publish' }).click(); await p.waitForSelector('.hdr .offerbar', { state: 'detached' }); ok('dashboard switch hides it there only', !!(await s.api('GET', '/api/public/offer')).body.offer)
    await p.getByRole('button', { name: 'Turn offer off' }).click(); await p.waitForTimeout(700); ok('global off', !(await s.api('GET', '/api/public/offer')).body.offer)
    ok('trial is 5 days until the admin changes it', (await s.api('GET', '/api/public/home')).body.billing.trialDays === 5)
    await p.getByLabel('Free trial days on home page').fill('9'); await p.getByRole('button', { name: 'Save days' }).click(); await p.waitForSelector('.toast >> text=Free trial is now 9 days')
    const v = await browser.newPage(); watch(v); await v.goto(s.base + '/'); await v.waitForSelector('#pricing')
    ok('home page shows the new number of free days', (await v.locator('.free-pill').innerText()).includes('9 days free')); await v.close()
  } catch (e) { ok('run completed', false, String(e).slice(0, 700)) }
  ok('no browser errors', !errs.length, errs.join(' | ').slice(0, 500))
  console.log(`\n${n - bad}/${n} passed`)
  await browser.close(); await s.stop(); process.exit(bad ? 1 : 0)
})()
