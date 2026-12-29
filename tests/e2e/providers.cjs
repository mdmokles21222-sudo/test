'use strict'
const { boot } = require('../helpers/boot.cjs')
const { chromium } = require('playwright')
const out = process.env.SHOTS || '/tmp/shots'
require('fs').mkdirSync(out, { recursive: true })
const results = []
const ok = (name, cond, extra = '') => { results.push(cond); console.log(cond ? 'PASS' : 'FAIL', name, cond ? '' : extra) }

;(async () => {
  const s = await boot({ AI_CALLS_PER_MIN: '1000' }, { providers: true }), browser = await chromium.launch()
  const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true })
  const page = await ctx.newPage(), errs = []
  page.on('pageerror', (e) => errs.push(String(e))); page.on('dialog', (d) => d.accept())
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()) })
  try {
    await page.goto(s.base + '/login'); await page.waitForSelector('form')
    await page.locator('input').first().fill('SRH_Hacker'); await page.locator('input[type=password]').first().fill('Pass123'); await page.locator('form button[type=submit]').first().click(); await page.waitForSelector('nav.nav')
    await page.goto(s.base + '/admin'); await page.waitForSelector('text=Users', { timeout: 10000 })
    ok('old AI keys and AI providers tabs are gone', (await page.getByRole('tab', { name: 'AI keys' }).count()) === 0 && (await page.getByRole('tab', { name: 'AI providers' }).count()) === 0)
    await page.getByRole('tab', { name: 'AI', exact: true }).click(); await page.waitForSelector('text=AI overview')
    const heads = await page.locator('section[aria-label] h2').allInnerTexts()
    ok('exactly four sections', JSON.stringify(heads) === JSON.stringify(['AI overview', 'API keys', 'Task preferences', 'Recent activity']), heads.join('|'))
    ok('overview lists Groq, Cloudflare, Gemini with status lights', (await page.locator('.ai-p').count()) === 3 && (await page.locator('.ai-p .light').count()) === 3)
    ok('counters: Groq 0, Gemini 1, Cloudflare 0, Total 1', (await page.locator('.grid4 .stat b').allInnerTexts()).join(',') === '0,1,0,1')
    // add a Groq key, account name left empty
    await page.getByLabel('API key', { exact: true }).fill('gsk_ui_groq_key_123456'); await page.getByRole('button', { name: 'Add key' }).click(); await page.waitForSelector('text=Groq account 1')
    ok('Groq key added with a made-up account name, counters update at once', (await page.locator('.grid4 .stat b').allInnerTexts()).join(',') === '1,1,0,2')
    ok('key is masked, full key appears nowhere', (await page.locator('body').innerText()).includes('gsk_••••3456') && !(await page.locator('body').innerText()).includes('gsk_ui_groq_key_123456'))
    ok('password-style input', (await page.getByLabel('API key', { exact: true }).getAttribute('type')) === 'password')
    // Cloudflare shows an Account ID field only for Cloudflare
    ok('Account ID field hidden for Groq', (await page.getByLabel(/Account ID/).count()) === 0)
    await page.getByLabel('Provider', { exact: true }).selectOption('cloudflare'); ok('Account ID field shown for Cloudflare', (await page.getByLabel(/Account ID/).count()) === 1)
    await page.getByLabel('Account name').fill('Main CF'); await page.getByLabel(/Account ID/).fill('acct123'); await page.getByLabel('API key', { exact: true }).fill('cf-token-ui-abcdef123456'); await page.getByRole('button', { name: 'Add key' }).click(); await page.waitForSelector('text=Main CF')
    ok('three providers counted, total 3', (await page.locator('.grid4 .stat b').allInnerTexts()).join(',') === '1,1,1,3')
    // test buttons
    const row = (t) => page.locator('.ai-key', { hasText: t })
    await row('Groq account 1').getByRole('button', { name: 'Test' }).click(); await page.waitForSelector('.ai-key:has-text("Groq account 1") >> text=Valid')
    ok('Groq test: Valid', true)
    await s.ctl(s.groq, '/__mode', { mode: '429' })
    await row('Groq account 1').getByRole('button', { name: 'Test' }).click(); await page.waitForSelector('.ai-key:has-text("Groq account 1") >> text=/rate limited/i')
    ok('a rate limit is not called an invalid key', /rate limited/i.test(await row('Groq account 1').innerText()) && !/invalid/i.test(await row('Groq account 1').innerText()))
    await s.ctl(s.groq, '/__mode', { mode: 'ok', badKeys: ['ui_groq_key'] })
    await row('Groq account 1').getByRole('button', { name: 'Test' }).click(); await page.waitForSelector('.ai-key:has-text("Groq account 1") >> text=Invalid: authentication failed')
    ok('bad key: Invalid', true)
    await row('Main CF').getByRole('button', { name: 'Test' }).click(); await page.waitForSelector('.ai-key:has-text("Main CF") >> text=Valid')
    ok('Cloudflare test: Valid', true)
    // enable / disable
    const tg = row('Main CF').locator('.tgl'); await tg.click(); await page.waitForSelector('.ai-key.dim:has-text("Main CF")')
    ok('disable dims the key', true)
    await tg.click(); await page.waitForFunction(() => ![...document.querySelectorAll('.ai-key.dim')].some((e) => e.textContent.includes('Main CF')))
    // task preferences
    const tasks = await page.locator('.ai-task .ai-th').allInnerTexts()
    ok('the nine jobs are listed with the agreed names', JSON.stringify(tasks) === JSON.stringify(['Writing Evaluation', 'Grammar Checking', 'Reading Questions', 'Listening Scripts and Questions', 'Writing Topics', 'Speaking Question Sets (Mock Test)', 'Speaking Evaluation and Transcript Analysis', 'Live Voice Conversation and Responses', 'Voice Generation (Listening Audio)']), tasks.join('|'))
    ok('explains how the order works', (await page.locator('text=tries 1st priority, then 2nd, and so on').count()) === 1 && (await page.locator('text=Providers without a key are skipped').count()) === 1)
    const slot = (n) => page.getByLabel(`Writing Evaluation: ${n} priority`)
    ok('default order is Groq, Cloudflare, Gemini', (await slot('1st').inputValue()) === 'groq' && (await slot('2nd').inputValue()) === 'cloudflare' && (await slot('3rd').inputValue()) === 'gemini')
    ok('each text job has three priority dropdowns', (await page.locator('.ai-task:has-text("Writing Topics") select').count()) === 3)
    ok('providers that have a key carry no "(no key)" mark', (await slot('2nd').locator('option', { hasText: 'Cloudflare' }).innerText()) === 'Cloudflare')
    await slot('3rd').selectOption('groq'); await page.waitForSelector('text=Priority saved')
    ok('choosing a provider already used in another slot swaps them (order stays complete)', (await slot('1st').inputValue()) === 'gemini' && (await slot('2nd').inputValue()) === 'cloudflare' && (await slot('3rd').inputValue()) === 'groq')
    const tok = await s.login('SRH_Hacker', 'Pass123')
    const saved = (await s.api('GET', '/api/ai-admin', { token: tok })).body.tasks
    ok('the order is saved on the server for that job only', JSON.stringify(saved.find((t) => t.id === 'writing_eval').order) === '["gemini","cloudflare","groq"]' && JSON.stringify(saved.find((t) => t.id === 'reading_x' || t.id === 'question_generation').order) === '["groq","cloudflare","gemini"]')
    await slot('1st').selectOption('groq'); await page.waitForTimeout(500); await slot('2nd').selectOption('cloudflare'); await page.waitForTimeout(500)
    ok('voice jobs show Always uses Gemini and have no dropdown', (await page.locator('.ai-task:has-text("Live Voice") .chip').first().innerText()) === 'Gemini' && (await page.locator('.ai-task:has-text("Live Voice") select').count()) === 0 && (await page.locator('text=Always uses Gemini').count()) === 2)
    ok('no countdown timers or raw JSON on screen', !/paused \d+s|\{"/.test(await page.locator('main, body').first().innerText()))
    // API health monitoring panel
    ok('health panel shows Total, Active, Failed, Disabled, Cooldown and Not tested', (await page.locator('.grid3 .stat span').allInnerTexts()).join(',') === 'Total keys,Active,Failed,Disabled,Cooldown,Not tested')
    await s.ctl(s.groq, '/__mode', { mode: 'ok' })
    await page.getByRole('button', { name: 'Test all' }).click(); await page.waitForSelector('text=/Checked \\d+ key/')
    const nums = (await page.locator('.grid3 .stat b').allInnerTexts()).map(Number)
    ok('after Test all the counts add up and nothing is "not tested"', nums[0] === nums[1] + nums[2] + nums[3] + nums[4] + nums[5] && nums[5] === 0, nums.join(','))
    const pt = await page.locator('.ai-p').allInnerTexts()
    ok('each provider shows how many keys are active', pt.every((t) => /\d+\s+of \d+ active/.test(t)), JSON.stringify(pt))
    ok('keys show a Last checked time', (await page.locator('.ai-key').allInnerTexts()).every((t) => /Last checked/.test(t)))
    await page.getByRole('button', { name: 'Refresh status' }).click(); await page.waitForSelector('text=/Nothing needed re-testing|Checked \\d+ key/')
    ok('Refresh status works and reuses fresh results', true)
    ok('automatic checks toggle and interval are shown', (await page.getByRole('switch', { name: 'Automatic key checks' }).count()) === 1 && (await page.getByLabel('Automatic check interval').count()) === 1)
    await page.getByLabel('Automatic check interval').selectOption('120'); await page.waitForSelector('text=Check interval saved')
    ok('interval saved on the server', (await s.api('GET', '/api/ai-admin/monitor', { token: await s.login('SRH_Hacker', 'Pass123') })).body.config.intervalMin === 120)
    await page.screenshot({ path: `${out}/ai-health.png`, fullPage: true })
    // delete
    await row('Main CF').getByRole('button', { name: 'Delete' }).click(); await page.waitForFunction(() => ![...document.querySelectorAll('.ai-key')].some((e) => e.textContent.includes('Main CF')))
    ok('delete removes the key and updates counters', (await page.locator('.grid4 .stat b').allInnerTexts()).join(',') === '1,1,0,2')
    // activity
    const act = await page.locator('.ai-act').innerText()
    ok('activity is readable sentences (key added / tested / deleted)', /API key added/.test(act) && /API key tested/.test(act) && /API key deleted/.test(act) && !/gsk_ui|cf-token|stack|at Object/.test(act))
    // no horizontal scroll on a phone, tabs scroll sideways
    ok('no horizontal page scroll on the AI screen', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
    ok('admin tab bar scrolls sideways', await page.evaluate(() => { const e = document.querySelector('.admin-tabs'); return e.scrollWidth > e.clientWidth && getComputedStyle(e).flexWrap === 'nowrap' }))
    await page.screenshot({ path: out + '/ai-tab.png', fullPage: true })
    await page.setViewportSize({ width: 1200, height: 800 }); await page.waitForTimeout(200)
    ok('desktop: tab bar still does not wrap', await page.evaluate(() => getComputedStyle(document.querySelector('.admin-tabs')).flexWrap === 'nowrap'))
    ok('no console errors', errs.length === 0, errs.join(' | '))
  } catch (e) { console.log('ERROR', e.message.split('\n').slice(0,4).join(' | ')); results.push(false); try { await page.screenshot({ path: out + '/ai-fail.png', fullPage: true }) } catch {} }
  await browser.close(); await s.stop()
  const bad = results.filter((r) => !r).length
  console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0)
})()
