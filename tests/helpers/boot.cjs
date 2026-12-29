'use strict'
// Starts the REAL server.cjs (from a temp copy, so the project's data/ folder is never touched)
// against the fake Gemini and fake Sheet servers.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')
const fakeGemini = require('./fake-gemini.cjs')
const fakeSheet = require('./fake-sheet.cjs')
const fakeOpenAI = require('./fake-openai.cjs')
const fakeCloudflare = require('./fake-cloudflare.cjs')
const fakeDict = require('./fake-dict.cjs')

const ROOT = path.resolve(__dirname, '..', '..')

async function boot(extraEnv = {}, { providers = false } = {}) {
  const gem = await fakeGemini.start()
  const groq = providers ? await fakeOpenAI.start(gem.build, 'groq') : null
  const cf = providers ? await fakeCloudflare.start(gem.build) : null
  const sheet = await fakeSheet.start()
  const dict = await fakeDict.start()
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fluently-test-'))
  for (const f of ['app.js', 'server.cjs']) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f))
  fs.cpSync(path.join(ROOT, 'ext'), path.join(dir, 'ext'), { recursive: true })
  fs.cpSync(path.join(ROOT, 'dist'), path.join(dir, 'dist'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'data'))
  const port = 20000 + Math.floor(Math.random() * 20000)
  const env = {
    ...process.env, PORT: String(port), GOOGLE_GEMINI_BASE_URL: `http://127.0.0.1:${gem.port}`,
    GEMINI_API_KEY: 'fake-test-key-123456', APPS_SCRIPT_URL: `http://127.0.0.1:${sheet.port}/exec`, SHEET_SECRET: 'test',
    DICTIONARY_BASE_URL: `http://127.0.0.1:${dict.port}`,
    AI_MONITOR: 'off', ADMIN_PASSWORD: 'Pass123',
    // the suites predate these protections: the math check is off and the unused legacy AI routes are on, for tests only
    LOGIN_CAPTCHA: 'off', ENABLE_LEGACY_AI: '1', LEGACY_AI_PER_MIN: '1000', LIVE_CONNECT_PER_MIN: '1000',
    ...(providers ? { GROQ_BASE_URL: `http://127.0.0.1:${groq.port}/v1`, CLOUDFLARE_BASE_URL: `http://127.0.0.1:${cf.port}` } : {}),
    ...extraEnv,
  }
  let child, log = ''
  async function launch() {
    child = spawn(process.execPath, ['app.js'], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] })
    log = ''
    child.stdout.on('data', (d) => (log += d))
    child.stderr.on('data', (d) => (log += d))
    await new Promise((resolve, reject) => {
      const t0 = Date.now()
      const iv = setInterval(() => {
        if (/running on/.test(log)) { clearInterval(iv); resolve() }
        else if (child.exitCode !== null) { clearInterval(iv); reject(new Error('server exited: ' + log)) }
        else if (Date.now() - t0 > 15000) { clearInterval(iv); reject(new Error('server start timeout: ' + log)) }
      }, 100)
    })
  }
  await launch()
  async function restart() { // a normal stop (SIGTERM, like a redeploy) and start again on the same data folder
    const c = child
    c.kill('SIGTERM')
    await new Promise((r) => (c.exitCode !== null ? r() : c.once('exit', r)))
    await launch()
  }
  const base = `http://127.0.0.1:${port}`
  async function api(method, p, { token, body, raw } = {}) {
    const r = await fetch(base + p, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })
    if (raw) return r
    let j = null
    try { j = await r.json() } catch { /* not json */ }
    return { status: r.status, body: j, headers: r.headers }
  }
  const gemCtl = (path, body) => fetch(`http://127.0.0.1:${gem.port}${path}`, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined }).then((r) => r.json())
  return {
    base, port, dir, api, gem, sheet, gemCtl, groq, cf, dict, restart, getLog: () => log,
    ctl: (h, p, body) => fetch(`http://127.0.0.1:${h.port}${p}`, { method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined }).then((r) => r.json()),
    setMode: (mode) => gemCtl('/__mode', { mode }),
    async login(username, password) { const r = await api('POST', '/api/auth/login', { body: { username, password } }); return r.body && r.body.token },
    async stop() { child.kill(); gem.close(); sheet.close(); dict.close(); if (groq) groq.close(); if (cf) cf.close(); await new Promise((r) => setTimeout(r, 150)); fs.rmSync(dir, { recursive: true, force: true }) },
  }
}

module.exports = { boot }
