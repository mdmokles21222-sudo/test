'use strict'
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const out = process.env.SHOTS || '/tmp/shots'
require('fs').mkdirSync(out, { recursive: true })
const results = []
const ok = (name, cond, extra = '') => { results.push([cond, name]); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }
const curIdx = (page) => page.evaluate(() => { const e = document.querySelector('.rw.cur'); return e ? Number(e.dataset.i) : -1 })

;(async () => {
  const s = await boot(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })
  const page = await ctx.newPage(), errs = []
  const completes = []
  page.on('request', (r) => { if (r.url().includes('/api/bank/complete')) completes.push(r.postData()) })
  page.on('pageerror', (e) => errs.push(String(e)))
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
  try {
    await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.getByRole('button', { name: /create/i }).first().click(); await page.locator('input').first().fill('reader1')
    for (const el of await page.locator('input[type=password]').all()) await el.fill('secret123')
    await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')

    // ---------- READING ----------
    await page.goto(s.base + '/reading'); await page.waitForSelector('text=Choose your pace')
    await page.screenshot({ path: `${out}/r1-setup.png` })
    ok('3 speeds offered', (await page.locator('.grid3 button').count()) === 3)
    await page.locator('.grid3 button', { hasText: 'Fast' }).click()
    await page.getByRole('button', { name: /Get a passage/ }).click()
    await page.waitForSelector('.rw', { timeout: 20000 })
    const n = await page.locator('.rw').count(); ok('passage rendered word by word', n >= 200, String(n))
    ok('starts at first word, not playing', (await curIdx(page)) === 0)
    await page.getByRole('button', { name: 'Start', exact: true }).click(); await page.waitForTimeout(1600)
    const a = await curIdx(page); ok('highlight advances while playing', a > 2, String(a))
    await page.screenshot({ path: `${out}/r2-playing.png` })
    await page.getByRole('button', { name: 'Pause' }).click(); const b = await curIdx(page); await page.waitForTimeout(700)
    ok('pause stops the highlight', (await curIdx(page)) === b)
    await page.locator('#rw100').click(); ok('tap a word jumps there', (await curIdx(page)) === 100, String(await curIdx(page)))
    await page.getByRole('button', { name: 'Next sentence' }).click(); ok('next sentence moves forward', (await curIdx(page)) > 100)
    await page.getByRole('button', { name: 'Previous sentence' }).click(); ok('previous sentence moves back', (await curIdx(page)) <= 100 + 40)
    await page.getByRole('button', { name: 'Restart' }).click(); ok('restart returns to word 1', (await curIdx(page)) === 0)
    await page.getByRole('button', { name: 'Tap word: meaning' }).click(); await page.locator('#rw3').click()
    await page.waitForSelector('[role=dialog]'); ok('tap-for-meaning opens the word sheet', true)
    await page.screenshot({ path: `${out}/r3-meaning.png` })
    await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Tap word: jump' }).click()
    await page.locator(`#rw${n - 1}`).click(); await page.getByRole('button', { name: /Resume|Start/ }).click()
    await page.waitForSelector('text=Finished reading', { timeout: 8000 }); ok('finish screen with time and wpm', await page.locator('text=words per minute').count() > 0)
    await page.screenshot({ path: `${out}/r4-finish.png` })
    await page.getByRole('button', { name: /Answer \d+ questions/ }).click(); await page.waitForSelector('.opt')
    let qn = 0
    for (;;) {
      await page.locator('.opt').first().click(); qn++
      ok(`instant feedback after answer ${qn}`, await page.locator('[role=status]').count() > 0)
      if (qn === 1) await page.screenshot({ path: `${out}/r5-feedback.png` })
      const lastBtn = page.getByRole('button', { name: /See my result|^Next$/ }); const label = await lastBtn.textContent()
      await lastBtn.click(); if (/result/.test(label)) break
      await page.waitForTimeout(150)
    }
    await page.waitForSelector('text=Well done'); ok('quiz result shown', true)
    await page.waitForTimeout(400); ok('finishing the quiz reports the passage as done', completes.length >= 1 && /"id":"r-/.test(completes[0] || ''))
    await page.screenshot({ path: `${out}/r6-done.png` })
    const rd = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('ielts_planner_v2:')); return JSON.parse(localStorage.getItem(k)).readings })
    ok('reading saved to progress', Array.isArray(rd) && rd.length === 1 && rd[0].total >= 3 && rd[0].wpm === 300, JSON.stringify(rd))

    // ---------- LISTENING ----------
    await page.goto(s.base + '/listening'); await page.waitForSelector('text=Make a listening exercise')
    await page.screenshot({ path: `${out}/l1-setup.png` })
    const links = page.locator('a[target=_blank][rel*=noopener]'); ok('official resource links open in a new tab', (await links.count()) >= 3, String(await links.count()))
    ok('no scraped/hotlinked audio on the setup screen', (await page.locator('audio').count()) === 0)
    await page.getByRole('button', { name: /Make a listening exercise/ }).click()
    await page.waitForSelector('audio', { state: 'attached', timeout: 30000 }); await page.waitForFunction(() => { const a = document.querySelector('audio'); return a && a.duration > 0 }, null, { timeout: 30000 })
    ok('audio loaded (blob URL, with duration)', true); ok('label says AI-generated, not official', await page.locator('text=not an official IELTS recording').count() > 0)
    ok('script hidden before finishing', await page.locator('text=The script').count() === 0)
    await page.getByRole('button', { name: 'Play', exact: true }).click(); await page.waitForTimeout(1200)
    ok('audio plays', await page.evaluate(() => document.querySelector('audio').currentTime > 0.3))
    await page.getByRole('button', { name: 'Speed 1.25x' }).click(); ok('speed control works', await page.evaluate(() => document.querySelector('audio').playbackRate === 1.25))
    await page.getByRole('button', { name: 'Forward 10 seconds' }).click(); await page.getByRole('button', { name: 'Pause' }).click()
    await page.getByRole('button', { name: 'Replay from start' }).click(); await page.waitForTimeout(300); await page.getByRole('button', { name: 'Pause' }).click()
    ok('replay restarts near the beginning', await page.evaluate(() => document.querySelector('audio').currentTime < 2))
    await page.screenshot({ path: `${out}/l2-player.png` })
    const cards = await page.locator('.card:has(.opt)').count(); ok('questions shown', cards >= 3, String(cards))
    for (let i = 0; i < cards; i++) await page.locator('.card:has(.opt)').nth(i).locator('.opt').first().click()
    await page.getByRole('button', { name: 'Check my answers' }).click()
    await page.waitForSelector('text=The script', { timeout: 15000 }); ok('result + script revealed after submitting', true)
    ok('review has explanations', await page.locator('details.acc').count() >= 3)
    await page.screenshot({ path: `${out}/l3-result.png`, fullPage: false })
    await page.locator('.tw').first().click(); await page.waitForSelector('[role=dialog]'); ok('tap a script word for its meaning', true)
    await page.keyboard.press('Escape')
    const ld = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => x.startsWith('ielts_planner_v2:')); return JSON.parse(localStorage.getItem(k)).listenings })
    ok('listening saved to progress', Array.isArray(ld) && ld.length === 1 && ld[0].total >= 3, JSON.stringify(ld))
    ok('no runtime errors', errs.length === 0, errs.join(' | ').slice(0, 500))
  } catch (e) { ok('run completed', false, String(e).slice(0, 700)); await page.screenshot({ path: `${out}/rl-fail.png` }).catch(() => {}) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r[0]).length
  console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
