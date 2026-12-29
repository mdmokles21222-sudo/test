'use strict'
const fs = require('fs')
const path = require('path')
const { boot } = require('../helpers/boot.cjs')
const { passage } = require('../helpers/fake-gemini.cjs')
const { chromium } = require('playwright')
const out = process.env.SHOTS || '/tmp/shots'
fs.mkdirSync(out, { recursive: true })
const results = []
const ok = (name, cond, extra = '') => { results.push([cond, name]); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }
;(async () => {
  const s = await boot(), browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] })
  const A = (await s.api('POST', '/api/auth/login', { body: { username: 'SRH_Hacker', password: 'Pass123' } })).body.token
  const reg = await s.api('POST', '/api/auth/register', { body: { username: 'mockstud', password: 'secret123' } })
  const U = reg.body.token
  const mk = async (token, w = 390, h = 800) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, permissions: ['microphone'] })
    // SECURITY PATCH: the session now lives in an httpOnly cookie plus a readable CSRF cookie, not localStorage -
    // seed both directly so this pre-authenticated context looks the same as a real signed-in browser.
    await ctx.addCookies([
      { name: 'fl_token', value: token, url: s.base, httpOnly: true, sameSite: 'Lax' },
      { name: 'fl_csrf', value: 'test-csrf-' + Math.random().toString(36).slice(2), url: s.base, httpOnly: false, sameSite: 'Lax' },
    ])
    // recordings are minutes long: play them 16x faster so the test does not wait for real time
    await ctx.addInitScript(() => { const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { this.playbackRate = 16; return p.call(this) } })
    const page = await ctx.newPage(), errs = []
    page.on('pageerror', (e) => errs.push(String(e)))
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
    return { page, errs, ctx }
  }
  try {
    // ---------- ADMIN builds a mock through the screen ----------
    const adm = await mk(A)
    await adm.page.goto(s.base + '/admin'); await adm.page.waitForSelector('[role=tab]')
    await adm.page.getByRole('tab', { name: 'Mock tests' }).click()
    await adm.page.getByPlaceholder('Title (optional)').fill('Mock test E2E')
    await adm.page.getByRole('button', { name: 'New mock' }).click()
    await adm.page.getByRole('button', { name: 'Build', exact: true }).click()
    await adm.page.waitForSelector('.band-pill:has-text("Ready")', { timeout: 180000 })
    ok('admin builds a full mock from the screen (9 parts, ends Ready)', true)
    await adm.page.screenshot({ path: `${out}/m0-admin.png` })
    // admin renames it from the screen
    await adm.page.getByRole('button', { name: 'Rename' }).click()
    await adm.page.getByLabel('Mock test name').fill('Academic Mock 1'); await adm.page.getByRole('button', { name: 'Save', exact: true }).click()
    await adm.page.waitForSelector('b:has-text("Academic Mock 1")')
    ok('admin can rename a mock from the screen', true)
    ok('admin sees the show/hide switch and the finished count', (await adm.page.locator('.tgl').count()) === 1 && (await adm.page.locator('text=Finished by 0 students').count()) === 1)
    await adm.ctx.close()
    const listed = (await s.api('GET', '/api/mock/list', { token: A })).body.mocks
    ok('students cannot fetch a list, the admin has exactly one ready mock', (await s.api('GET', '/api/mock/list', { token: U })).status === 403 && listed.length === 1 && listed[0].title === 'Academic Mock 1')
    const mockFile = path.join(s.dir, 'data', 'mocks', listed[0].id, 'mock.json')
    const M = JSON.parse(fs.readFileSync(mockFile, 'utf8'))

    // ---------- STUDENT ----------
    const { page, errs } = await mk(U)
    await page.goto(s.base + '/mock'); await page.waitForSelector('text=Start now')
    ok('Mock tab is in the bottom navigation', (await page.locator('nav.nav a', { hasText: 'Mock' }).count()) === 1)
    await page.screenshot({ path: `${out}/m1-start.png` })
    ok('start screen has the Mock Test image and Start now, and no list of mocks', (await page.locator('svg.mock-hero').count()) === 1 && (await page.getByRole('button', { name: 'Start now' }).count()) === 1 && (await page.locator('text=Academic Mock 1').count()) === 0)
    await page.getByRole('button', { name: 'Start now' }).click(); await page.waitForSelector('text=Academic Mock 1')
    ok('Start now opens the (only) mock and shows its name', true)
    await page.waitForSelector('text=0/4 done')
    ok('four sections offered', (await page.locator('.sec-card').count()) === 4)

    // Listening: part 1 first, resume check after reload
    await page.locator('.sec-card', { hasText: 'Listening' }).click(); await page.waitForSelector('text=section 1 of 4')
    const pick = async (g, correct) => { const q = M.listening.flatMap((p) => p.questions)[g]; const k = correct ? q.answerIndex : (q.answerIndex + 1) % q.options.length; await page.locator(`[aria-label="Question ${g + 1}"] button`).nth(k).click() }
    ok('Next is locked until the recording has played', await page.getByRole('button', { name: 'Next section' }).isDisabled())
    await pick(0, true)
    await page.reload(); await page.waitForSelector('text=section 1 of 4')
    ok('answers survive a reload', (await page.locator('[aria-label="Question 1"] button[aria-checked=true]').count()) === 1)
    for (let part = 0; part < 4; part++) {
      if (part > 0) await page.waitForSelector(`text=section ${part + 1} of 4`)
      await page.getByRole('button', { name: 'Play recording' }).click()
      await page.waitForSelector('text=The recording has finished', { timeout: 60000 })
      if (part === 0) {
        ok('recording plays once: no second play button', (await page.getByRole('button', { name: 'Play recording' }).count()) === 0)
        await page.screenshot({ path: `${out}/m2-listening.png` })
      }
      for (let i = 0; i < 10; i++) { const g = part * 10 + i; if (g === 0) continue; await pick(g, g < 30) } // Q1 was answered before the reload
      await page.getByRole('button', { name: part < 3 ? 'Next section' : /Finish Listening/ }).click()
    }
    await page.waitForSelector('text=1/4 done', { timeout: 20000 })
    ok('Listening: 30/40 gives band 7', (await page.locator('.sec-card', { hasText: 'Listening' }).locator('.band-pill').innerText()) === '7')

    // Reading: 23 right, the rest left empty -> band 6
    await page.locator('.sec-card', { hasText: 'Reading' }).click(); await page.waitForSelector('[role=timer]')
    ok('Reading shows a 60 minute timer', /^(59|60):\d\d$/.test((await page.locator('.tmr span').nth(1).innerText()).trim()))
    const RQ = M.reading.flatMap((p) => p.questions); let gq = 0
    for (let t = 0; t < 3; t++) {
      await page.getByRole('tab', { name: `Passage ${t + 1}` }).click()
      for (let i = 0; i < M.reading[t].questions.length; i++, gq++) if (gq < 23) await page.locator(`[aria-label="Question ${gq + 1}"] button`).nth(RQ[gq].answerIndex).click()
    }
    await page.screenshot({ path: `${out}/m3-reading.png` })
    await page.getByRole('button', { name: 'Submit Reading' }).click(); await page.waitForSelector('text=17 questions not answered')
    await page.getByRole('button', { name: 'Submit', exact: true }).click(); await page.waitForSelector('text=2/4 done', { timeout: 20000 })
    ok('Reading: 23/40 gives band 6', (await page.locator('.sec-card', { hasText: 'Reading' }).locator('.band-pill').innerText()) === '6')

    // Writing
    await page.locator('.sec-card', { hasText: 'Writing' }).click(); await page.waitForSelector('textarea')
    await page.getByRole('button', { name: /Submit Writing/ }).click()
    ok('empty writing is refused with a clear message', await page.locator('text=at least 30 words').count() > 0)
    await page.locator('textarea').fill(passage(170))
    await page.getByRole('button', { name: /Task 2/ }).click(); await page.locator('textarea').fill(passage(270))
    await page.screenshot({ path: `${out}/m4-writing.png` })
    await page.getByRole('button', { name: /Submit Writing/ }).click(); await page.waitForSelector('text=3/4 done', { timeout: 30000 })
    ok('Writing band shown', (await page.locator('.sec-card', { hasText: 'Writing' }).locator('.band-pill').innerText()) === '8')

    // Speaking with the examiner
    await s.gemCtl('/__reset')
    await page.locator('.sec-card', { hasText: 'Speaking' }).click(); await page.waitForSelector('text=Examiner: James Clarke')
    await page.screenshot({ path: `${out}/m5-speaking-intro.png` })
    await page.getByRole('button', { name: /Begin speaking test/ }).click()
    await page.waitForSelector('.statusline >> text=Online', { timeout: 15000 })
    ok('examiner name shown during the call', await page.locator('text=You are talking with James Clarke, IELTS Examiner').count() === 1)
    const setup = (await s.gemCtl('/__setups'))[0]
    ok('examiner uses the Charon voice with the mock script', setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName === 'Charon' && /Where is your hometown/.test(JSON.stringify(setup.systemInstruction)))
    await page.waitForSelector('text=Part 1: Introduction and interview')
    await page.waitForTimeout(1500)
    await page.getByRole('button', { name: 'Move to Part 2' }).click()
    await page.waitForSelector('.cue'); ok('cue card shown for Part 2', (await page.locator('.cue').innerText()).includes('Describe a teacher'))
    await page.screenshot({ path: `${out}/m6-cue.png` })
    await page.getByRole('button', { name: 'I am ready to talk' }).click()
    await page.waitForTimeout(1200)
    await page.getByRole('button', { name: 'I have finished my answer' }).click()
    await page.getByRole('button', { name: /Finish the test/ }).waitFor({ timeout: 10000 })
    await page.waitForTimeout(3200)
    await page.getByRole('button', { name: /Finish the test/ }).click()
    await page.waitForFunction(() => document.querySelectorAll('.sec-card .band-pill').length === 4, null, { timeout: 40000 })
    const texts = (await s.gemCtl('/__live')).texts
    const order = ['START PART 1', 'START PART 2', 'PREPARATION TIME OVER', 'END PART 2', 'START PART 3', 'END TEST'].map((k) => texts.findIndex((t) => t.includes(k)))
    ok('examiner received every control cue in order', order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), JSON.stringify(texts))

    // Result + save
    await page.waitForSelector('text=Your mock result')
    ok('overall band is the rounded mean: (7+6+8+8)/4 = 7.25 -> 7.5', /^Overall band 7\.5\./.test(await page.locator('.share-grid canvas').getAttribute('aria-label')))
    ok('weakest skill is pointed out (Reading)', await page.locator('text=Focus on this first: Reading').count() === 1)
    await page.screenshot({ path: `${out}/m7-result.png`, fullPage: true })
    ok('speaking pronunciation is labelled as estimated', await page.locator('details', { hasText: 'Speaking: what went well' }).count() === 1)
    await page.locator('summary', { hasText: 'Speaking: what went well' }).click()
    ok('pronunciation marked "(estimated)" in the details', await page.locator('text=(estimated)').count() > 0)
    await page.waitForTimeout(3500)
    const st = (await s.api('GET', '/api/planner/state', { token: U })).body
    const mocks = (st.state || st).mocks
    ok('result saved once into the synced progress (L7 R6 W8 S8 overall 7.5)', mocks && mocks.length === 1 && mocks[0].L === 7 && mocks[0].R === 6 && mocks[0].W === 8 && mocks[0].S === 8 && mocks[0].o === 7.5, JSON.stringify(mocks))
    await page.reload(); await page.waitForSelector('text=Your mock result'); await page.waitForTimeout(2500)
    const st2 = (await s.api('GET', '/api/planner/state', { token: U })).body
    ok('reopening the page does not save the same mock twice', ((st2.state || st2).mocks || []).length === 1)
    ok('Mock screen links to the one score graph', await page.locator('text=Your mock score graph').count() > 0)
    await page.goto(s.base + '/progress'); await page.waitForSelector('text=Mock test scores')
    ok('Progress screen shows the mock score graph', await page.locator('svg[aria-label^="Mock test overall band history"]').count() === 1 && await page.locator('.mc-detail', { hasText: 'Speaking' }).count() > 0)
    await page.screenshot({ path: `${out}/m8-progress.png` })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)
    ok('no horizontal scroll', !overflow)
    ok('no runtime errors', errs.length === 0, errs.join(' | '))
  } catch (e) { ok('test run crashed: ' + e.message.split('\n')[0], false, e.stack) }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r[0]).length
  console.log(`${results.length - bad}/${results.length} passed`)
  process.exit(bad ? 1 : 0)
})()
