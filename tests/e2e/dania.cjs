'use strict'
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const out = process.env.SHOTS || '/tmp/shots'
require('fs').mkdirSync(out, { recursive: true })
const results = []
const ok = (name, cond, extra = '') => { results.push([cond, name]); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }

;(async () => {
  const s = await boot()
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['microphone'] })
  const page = await ctx.newPage(), errs = []
  page.on('pageerror', (e) => errs.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
  try {
    await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.getByRole('button', { name: /create/i }).first().click(); await page.locator('input').first().fill('talker1')
    for (const el of await page.locator('input[type=password]').all()) await el.fill('secret123')
    await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')
    await page.goto(s.base + '/speaking'); await page.waitForSelector('text=Other speaking partners')
    await page.screenshot({ path: `${out}/d1-voices.png` })
    const radios = page.locator('.char-card'); ok('4 other characters below the chosen one', (await radios.count()) === 4, String(await radios.count()))
    const txt = await page.locator('main, .page').first().innerText()
    ok('characters have their own names', ['Dania', 'Himel', 'Professor Whitfield', 'Olivia Brooks', 'Marcus Reid'].every((n) => txt.includes(n)), txt.slice(0, 300))
    ok('nav says Speaking, not Dania', (await page.locator('nav.nav').innerText()).includes('Speaking') && !(await page.locator('nav.nav').innerText()).includes('Dania'))
    ok('no Chat tab any more', (await page.getByRole('button', { name: 'Chat', exact: true }).count()) === 0)
    ok('old /dania link still opens Speaking', await (async () => { await page.goto(s.base + '/dania'); await page.waitForSelector('text=Other speaking partners'); return true })())
    ok('calm no-judgment wording', await page.locator('text=Nothing is graded').count() > 0)
    // animated characters
    ok('every character is a drawn cartoon (not a letter)', (await page.locator('.char-card svg.ch-svg').count()) === 4 && (await page.locator('.call svg.ch-svg').count()) === 1)
    const faces = await page.locator('.char-card svg.ch-svg').evaluateAll((els) => els.map((e) => e.innerHTML.length + ':' + (e.innerHTML.match(/#[0-9a-f]{6}/gi) || []).slice(0, 12).join('')))
    ok('the four other characters look different from each other', new Set(faces).size === 4, faces.map((f) => f.slice(0, 40)).join(' / '))
    ok('the big character is Dania at first and names itself for screen readers', (await page.locator('.call svg.ch-svg').getAttribute('aria-label')).startsWith('Dania'))
    await radios.nth(1).click(); await page.waitForSelector('.call svg[aria-label^="Professor Whitfield"]')
    ok('picking a card swaps the big character and they greet you', (await page.locator('.ch-bubble').innerText()).length > 5)
    await page.locator('.call svg.ch-svg').click(); await page.waitForSelector('.ch-bubble')
    ok('tapping the character makes them react and speak a friendly line', (await page.locator('.call svg.ch-svg.hop').count()) === 1)
    // the mouth is driven by CSS variables written by the lip-sync loop: closed at 0, tall at high --open, wide at high --wide, round at high --round
    const mouth = async (v) => page.evaluate((v) => { const ch = document.querySelector('.call .ch'); ch.classList.add('talk'); for (const k of ['open', 'wide', 'round', 'teeth']) ch.style.setProperty('--' + k, String(v[k] || 0)); const m = new DOMMatrix(getComputedStyle(ch.querySelector('.ch-mouth')).transform); const cl = +getComputedStyle(ch.querySelector('.ch-closed')).opacity, op = +getComputedStyle(ch.querySelector('.ch-mouth')).opacity; return { sx: m.a, sy: m.d, closed: cl, open: op } }, v)
    const m0 = await mouth({}), mAh = await mouth({ open: 0.8 }), mEe = await mouth({ open: 0.5, wide: 1 }), mOo = await mouth({ open: 0.5, round: 1 })
    ok('idle: smiling closed mouth shown, open mouth hidden', m0.closed > 0.9 && m0.open < 0.05, JSON.stringify(m0))
    ok('mouth opens taller with a louder voice (--open)', mAh.sy > m0.sy * 4 && mAh.sy > 0.8 && mAh.open > 0.9 && mAh.closed < 0.05, JSON.stringify([m0, mAh]))
    ok('mouth shapes differ: "ee" is wider and "oo" is narrower than the neutral mouth', mEe.sx > mAh.sx + 0.2 && mOo.sx < mAh.sx - 0.2, JSON.stringify([mEe.sx, mAh.sx, mOo.sx]))
    await page.evaluate(() => { const ch = document.querySelector('.call .ch'); for (const k of ['open', 'wide', 'round', 'teeth']) ch.style.setProperty('--' + k, '0'); ch.classList.remove('talk') })
    const himel = page.getByRole('button', { name: 'Choose Himel' })
    const tts = page.waitForResponse((r) => r.url().includes('/api/tts')); await himel.getByRole('button', { name: /Hear/ }).click(); const tr = await tts
    ok('voice preview calls /api/tts and succeeds', tr.status() === 200, String(tr.status()))
    ok('the character talks while the preview plays', await page.waitForSelector('.char-card .ch.talk', { timeout: 4000 }).then(() => true).catch(() => false))
    ok('after the preview ends the mouth returns to idle', await page.waitForFunction(() => !document.querySelector('.char-card .ch.talk'), null, { timeout: 15000 }).then(() => page.evaluate(() => [...document.querySelectorAll('.char-card .ch')].every((e) => +e.style.getPropertyValue('--open') === 0))).catch(() => false))
    await himel.click(); ok('pick Himel: moves to the top card', (await page.locator('.call svg.ch-svg').getAttribute('aria-label')).startsWith('Himel') && (await himel.count()) === 0)
    await s.gemCtl('/__reset')
    await page.getByRole('button', { name: /Talk to Himel/ }).click()
    await page.waitForSelector('.statusline >> text=Online', { timeout: 15000 })
    await page.waitForSelector('h2:has-text("Listening")', { timeout: 15000 }); ok('call shows Online + Listening', true)
    ok('character name shown during the call', await page.locator('text=You are talking with Himel').count() === 1)
    await page.screenshot({ path: `${out}/d2-live.png` })
    const setup = (await s.gemCtl('/__setups'))[0]
    ok('server used the chosen voice (Himel = Umbriel)', setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName === 'Umbriel')
    for (let i = 0; i < 30 && (await s.gemCtl('/__live')).messages === 0; i++) await page.waitForTimeout(250)
    ok('microphone audio streams to the server', (await s.gemCtl('/__live')).messages > 0)
    // rings react to sound: the browser's fake mic is a loud beep, so --lvl must rise above 0 while listening
    let maxLvl = 0
    for (let i = 0; i < 40; i++) { const v = parseFloat(await page.locator('.call').evaluate((e) => getComputedStyle(e).getPropertyValue('--lvl') || '0')); maxLvl = Math.max(maxLvl, v || 0); if (maxLvl > 0.05) break; await page.waitForTimeout(100) }
    ok('rings react to the microphone volume', maxLvl > 0.05, String(maxLvl))
    await page.getByRole('button', { name: 'End call' }).click(); await page.waitForSelector('text=Call Himel again'); ok('end call returns to the calm screen', true)
    await page.reload(); await page.waitForSelector('.char-card')
    ok('chosen character is remembered', (await page.locator('.call svg.ch-svg').getAttribute('aria-label')).startsWith('Himel'))
    await page.getByRole('button', { name: /Talk to Himel/ }).click(); await page.waitForSelector('h2:has-text("Listening")', { timeout: 15000 })
    await s.api('POST', '/api/auth/login', { body: { username: 'talker1', password: 'secret123' } })
    await page.waitForSelector('text=another device', { timeout: 10000 }).catch(() => {})
    ok('1-device rule ends the call with a clear message (or signs out)', (await page.locator('text=another device').count()) > 0 || (await page.locator('form').count()) > 0)
    ok('no runtime errors', errs.length === 0, errs.join(' | ').slice(0, 500))
  } catch (e) { ok('dania run completed', false, String(e).slice(0, 700)); await page.screenshot({ path: `${out}/d-fail.png` }).catch(() => {}) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r[0]).length
  console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
