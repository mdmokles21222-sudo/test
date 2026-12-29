'use strict'
const zlib = require('zlib')
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const out = process.env.SHOTS || '/tmp/shots'
require('fs').mkdirSync(out, { recursive: true })
const results = []
const ok = (name, cond, extra = '') => { results.push([cond, name]); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }
function png(n) { // tiny valid square PNG
  const crcT = (b) => { const c = Buffer.alloc(4); c.writeUInt32BE(zlib.crc32(b) >>> 0); return c }
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); return Buffer.concat([l, td, crcT(td)]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(n * 3, 120)]); const raw = Buffer.concat(Array.from({ length: n }, () => row))
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

;(async () => {
  const s = await boot(), browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  const page = await ctx.newPage(), errs = []
  page.on('pageerror', (e) => errs.push(String(e))); page.on('dialog', (d) => d.accept())
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
  const reg = async (u) => (await s.api('POST', '/api/auth/register', { body: { username: u, password: 'secret123' } })).body.token
  const t1 = await reg('stud1'), t2 = await reg('stud2')
  const A = (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token
  const cur = (await s.api('GET', '/api/admin/billing', { token: A })).body.billing
  await s.api('PUT', '/api/admin/billing', { token: A, body: { ...cur, bkash: { number: '01812345678' } } })
  const pay = await s.api('POST', '/api/billing/pay', { token: t1, body: { planId: 'monthly', method: 'bkash', trxId: 'TRX123456', senderNumber: '01712345678', note: 'test' } })
  ok('seed: student payment created', pay.status === 200, JSON.stringify(pay.body))
  try {
    // a normal student cannot open the admin screen
    await page.context().clearCookies(); await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.locator('input').first().fill('stud2'); await page.locator('input[type=password]').first().fill('secret123'); await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')
    await page.goto(s.base + '/admin'); await page.waitForTimeout(600)
    ok('student is redirected away from /admin', !(await page.locator('text=API keys').count()) && new URL(page.url()).pathname === '/')
    await page.evaluate(() => localStorage.clear())
    // admin login
    await page.context().clearCookies(); await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.locator('input').first().fill('SRH_Hacker'); await page.locator('input[type=password]').first().fill('Pass123'); await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')
    await page.goto(s.base + '/admin'); await page.waitForSelector('text=Users', { timeout: 10000 })
    ok('admin sees the admin screen with 13 tabs (including Mock tests, Content bank and AI)', (await page.locator('[role=tab]').count()) === 13)
    ok('no default-password warning when ADMIN_PASSWORD is set', await page.locator('text=default admin password').count() === 0)
    await page.screenshot({ path: `${out}/a1-users.png` })
    await page.waitForSelector('text=stud1'); ok('users listed', (await page.locator('text=stud2').count()) > 0)
    await page.getByPlaceholder('Search username').fill('stud2'); await page.waitForTimeout(900)
    ok('search filters users', (await page.locator('text=stud1').count()) === 0 && (await page.locator('text=stud2').count()) > 0)
    // disable stud2
    await page.locator('button[aria-expanded]', { hasText: 'stud2' }).click(); await page.getByRole('button', { name: 'Disable', exact: true }).click()
    await page.waitForSelector('.tag.bad:has-text("disabled")'); ok('disable user from the UI', true)
    const lg = await s.api('POST', '/api/auth/login', { body: { username: 'stud2', password: 'secret123' } }); ok('disabled student cannot sign in', lg.status >= 400, String(lg.status))
    await page.screenshot({ path: `${out}/a2-user-open.png` })
    await page.getByPlaceholder('Search username').fill('stud1'); await page.waitForTimeout(900)
    await page.locator('button[aria-expanded]', { hasText: 'stud1' }).click(); await page.getByRole('button', { name: 'Add days' }).click()
    await page.waitForSelector('.tag:has-text("subscribed")'); ok('add subscription days', true)
    // payments
    await page.getByRole('tab', { name: /Payments/ }).click(); await page.waitForSelector('text=TRX123456'); ok('pending payment shown', true)
    await page.screenshot({ path: `${out}/a3-payments.png` })
    await page.getByRole('button', { name: 'Approve', exact: true }).click(); await page.waitForSelector('text=No pending payments'); ok('approve payment', true)
    const nt = await s.api('GET', '/api/notifications', { token: t1 }); ok('student was notified of the approval', JSON.stringify(nt.body.items).includes('Payment approved'))
    await page.getByRole('button', { name: 'Approved' }).click(); await page.waitForSelector('text=TRX123456'); ok('approved filter lists it', true)
    // billing
    await page.getByRole('tab', { name: 'Billing' }).click(); await page.waitForSelector('text=Free trial days')
    await page.locator('input[type=number]').first().fill('10'); await page.getByRole('button', { name: 'Save billing', exact: true }).click(); await page.waitForTimeout(700)
    const bl = await s.api('GET', '/api/billing/status', { token: t1 }); ok('billing saved (trial days)', bl.body.trialDays === 10, JSON.stringify(bl.body.trialDays))
    await page.screenshot({ path: `${out}/a4-billing.png` })
    // notifications
    await page.getByRole('tab', { name: 'Notifications' }).click(); await page.waitForSelector('text=Send a message')
    ok('recipient box starts on Everyone', (await page.locator('.rp-all').count()) === 1 && (await page.locator('text=Sending to everyone').count()) === 1)
    const rp = page.getByLabel('Add people by username')
    await rp.fill('stud'); await page.waitForSelector('.rp-list li[role=option]')
    ok('typing shows matching users to pick', (await page.locator('.rp-list li[role=option]').count()) === 2)
    await rp.fill('nobody'); await page.waitForSelector('.rp-empty:has-text("No user named")'); ok('unknown name says so', true)
    await rp.press('Enter'); ok('Enter on an unknown name adds nothing', (await page.locator('.rp-tag').count()) === 0)
    await rp.fill('stud1'); await page.waitForSelector('.rp-list li[role=option]:has-text("@stud1")')
    await page.locator('.rp-list li[role=option]', { hasText: '@stud1' }).click()
    ok('picked user becomes a tag', (await page.locator('.rp-tag').allInnerTexts()).join('|').includes('@stud1') && (await page.locator('.rp-all').count()) === 0)
    ok('summary says one person', (await page.locator('text=Sending to 1 person').count()) === 1)
    await rp.fill('stud'); await page.waitForFunction(() => document.querySelectorAll('.rp-list li[role=option]').length === 1)
    ok('a picked user is not offered again', (await page.locator('.rp-list li[role=option]').allInnerTexts()).join('|').indexOf('stud1') === -1)
    await rp.press('Enter'); ok('Enter picks the highlighted match and adds a second tag', (await page.locator('.rp-tag').count()) === 2)
    await page.getByLabel('Remove stud2').click(); ok('x removes a tag', (await page.locator('.rp-tag').count()) === 1)
    await page.getByLabel('Title').fill('Hello'); await page.getByLabel('Message').fill('Keep going!'); await page.getByRole('switch').click()
    await page.screenshot({ path: (process.env.SHOTS || '/tmp/shots') + '/notify-tags.png', fullPage: true })
    await page.getByRole('button', { name: 'Send', exact: true }).click(); await page.waitForSelector('text=Sent messages'); await page.waitForTimeout(600)
    ok('after sending the recipients reset to Everyone', (await page.locator('.rp-tag').count()) === 0 && (await page.locator('.rp-all').count()) === 1)
    ok('sent list shows who it went to', (await page.locator('.card.flat', { hasText: 'Hello' }).first().innerText()).includes('to @stud1'))
    ok('only the picked person is a recipient (seen by 0 of 1)', (await page.locator('.card.flat', { hasText: 'Hello' }).first().innerText()).includes('of 1'))
    const nt2 = await s.api('GET', '/api/notifications', { token: t1 }); ok('targeted message reaches the student', JSON.stringify(nt2.body.items).includes('Keep going!'))
    ok('sent message is listed', await page.locator('b:has-text("Hello")').count() > 0)
    // contact
    await page.getByRole('tab', { name: 'Contact' }).click(); await page.getByLabel('WhatsApp number or link').fill('01712345678'); await page.getByRole('button', { name: 'Save contact' }).click(); await page.waitForTimeout(600)
    ok('contact saved', (await s.api('GET', '/api/storage-info')).body.contact.whatsapp.length > 5)
    await page.getByLabel('Facebook page link or username').fill('srh.ielts'); await page.getByRole('button', { name: 'Save contact' }).click(); await page.waitForTimeout(500)
    const guest = await (await browser.newContext({ viewport: { width: 390, height: 780 } })).newPage()
    await guest.goto(s.base + '/login'); await guest.waitForSelector('.contact-btn')
    const links = await guest.locator('.contact-btn').evaluateAll((els) => els.map((e) => ({ t: e.textContent.trim(), h: e.href, svg: !!e.querySelector('svg') })))
    ok('login screen shows WhatsApp and Facebook buttons with an icon each', links.length === 2 && links.every((l) => l.svg) && links[0].t === 'WhatsApp' && links[1].t === 'Facebook', JSON.stringify(links))
    ok('buttons open the right links (WhatsApp with a message ready to send)', /^https:\/\/wa\.me\/01712345678\?text=Hello%20Fluently/.test(links[0].h) && decodeURIComponent(links[0].h.split('text=')[1]).includes('help') && /^https:\/\/(www\.)?facebook\.com\/srh\.ielts$/.test(links[1].h), JSON.stringify(links))
    ok('no horizontal scroll with the buttons', await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    await guest.waitForTimeout(900); await guest.screenshot({ path: (process.env.SHOTS || '/tmp/shots') + '/contact-buttons.png', fullPage: true }); await guest.close()
    // keys
    await page.getByRole('tab', { name: 'AI', exact: true }).click(); await page.waitForSelector('text=AI overview')
    ok('AI tab shows the four sections', (await page.locator('section[aria-label]').count()) === 4)
    ok('server Gemini key shown masked only', (await page.locator('.ai-key code').first().innerText()).includes('••••') && !(await page.locator('body').innerText()).includes('fake-test-key-123456'))
    const sw = page.locator('.ai-key .tgl').first(); await sw.click(); await page.waitForFunction(() => document.querySelector('.ai-key.dim')); await sw.click(); await page.waitForFunction(() => !document.querySelector('.ai-key.dim')); ok('turn a key off and on', true)
    // database
    await page.getByRole('tab', { name: 'Database' }).click(); await page.waitForSelector('text=connected'); await page.getByRole('button', { name: 'Test connection' }).click(); await page.waitForSelector('text=Paste your Cloudflare Worker URL'); ok('database tab shows the server\'s validation message (test URL is not a Worker or Apps Script URL)', true)
    // branding
    await page.getByRole('tab', { name: 'Branding' }).click(); await page.waitForSelector('text=Logo')
    const fc = page.waitForEvent('filechooser'); await page.getByRole('button', { name: 'Upload PNG' }).click(); await (await fc).setFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png(256) })
    await page.waitForSelector('text=Remove'); ok('logo upload', (await s.api('GET', '/api/admin/config', { token: (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token })).body.hasLogo === true)
    await page.screenshot({ path: `${out}/a5-brand.png` })
    // settings
    await page.getByRole('tab', { name: 'Settings' }).click(); await page.waitForSelector('text=System check')
    await page.getByRole('button', { name: '2', exact: true }).click(); await page.waitForTimeout(500); ok('devices per account changed', (await s.api('GET', '/api/storage-info')).body.maxDevices === 2)
    ok('system check shows nothing until Run check is clicked', (await page.locator('text=Data folder is writable').count()) === 0 && (await page.locator('text=Run this after you host the app').count()) > 0)
    await page.getByRole('button', { name: 'Run check' }).click(); await page.waitForSelector('text=Data folder is writable')
    ok('system check lists the checks after Run check', (await page.locator('text=Data folder is writable').count()) > 0 && (await page.locator('text=HTTPS').count()) > 0)
    await page.getByLabel('Current admin password').fill('Pass123'); await page.getByLabel('New admin password').fill('NewPass456'); await page.getByRole('button', { name: 'Change password' }).click(); await page.waitForTimeout(800)
    ok('admin password changed', (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'NewPass456' } })).status === 200)
    await page.screenshot({ path: `${out}/a6-settings.png` })
    const r = await page.goto(s.base + '/admin?legacy=1'); ok('no old admin panel any more', !(await r.text()).includes('index-B2S9Pgg6.js') && !require('fs').existsSync(require('path').join(__dirname, '..', '..', 'dist', 'legacy.html')))
    ok('no runtime errors', errs.length === 0, errs.join(' | ').slice(0, 500))
  } catch (e) { ok('admin run completed', false, String(e).slice(0, 700)); await page.screenshot({ path: `${out}/a-fail.png` }).catch(() => {}) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r[0]).length
  console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
