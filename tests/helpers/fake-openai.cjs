'use strict'
// A fake OpenAI-compatible server (stands in for Groq, Cloudflare Workers AI or any custom provider in tests).
// It answers with the same fake content the fake Gemini builds, so the app's own validation runs for real.
const http = require('http')

function start(build, label = 'fake') {
  const state = { mode: 'ok', calls: [], lightCalls: [], light: false, badKeys: new Set(), limitedKeys: new Set(), delayMs: 0 }
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', (d) => (body += d))
    req.on('end', async () => {
      const url = new URL(req.url, 'http://x')
      res.setHeader('Content-Type', 'application/json')
      if (url.pathname === '/__mode') { const j = JSON.parse(body || '{}'); state.mode = j.mode; state.badKeys = new Set(j.badKeys || []); state.limitedKeys = new Set(j.limitedKeys || []); state.delayMs = j.delayMs || 0; state.light = !!j.light; return res.end('{}') }
      if (url.pathname === '/__calls') return res.end(JSON.stringify(state.calls))
      if (url.pathname === '/__light') return res.end(JSON.stringify(state.lightCalls))
      if (url.pathname === '/__reset') { state.calls.length = 0; state.lightCalls.length = 0; return res.end('{}') }
      // the free "list models" check used by the key monitor (only when a test switches it on; otherwise 404 like a provider without one)
      if (state.light && req.method === 'GET' && /\/models$/.test(url.pathname)) {
        const a = String(req.headers.authorization || '')
        state.lightCalls.push({ auth: a })
        if (state.delayMs) await new Promise((r) => setTimeout(r, state.delayMs))
        if (state.mode === 'down') return req.socket.destroy()
        if ([...state.badKeys].some((k) => a.includes(k)) || state.mode === '401') { res.writeHead(401); return res.end(JSON.stringify({ error: { message: 'Invalid API Key' } })) }
        if ([...state.limitedKeys].some((k) => a.includes(k)) || state.mode === '429') { res.writeHead(429, { 'Retry-After': '2' }); return res.end(JSON.stringify({ error: { message: 'Rate limit reached' } })) }
        if (state.mode === '500') { res.writeHead(500); return res.end(JSON.stringify({ error: { message: 'internal error' } })) }
        return res.end(JSON.stringify({ object: 'list', data: [{ id: 'm' }] }))
      }
      if (!/\/chat\/completions$/.test(url.pathname)) { res.writeHead(404); return res.end('{}') }
      let j = {}
      try { j = JSON.parse(body) } catch { /* ignore */ }
      const auth = String(req.headers.authorization || '')
      const msgs = j.messages || []
      const user = (msgs.find((m) => m.role === 'user') || {}).content || ''
      const probe = /Reply with exactly this JSON/.test(user)
      state.calls.push({ label, auth, model: j.model, probe, format: j.response_format && j.response_format.type, strict: j.response_format && j.response_format.json_schema && j.response_format.json_schema.strict, maxTokens: j.max_tokens || j.max_completion_tokens, path: url.pathname, len: user.length })
      if (state.delayMs) await new Promise((r) => setTimeout(r, state.delayMs))
      const err = (status, message, headers = {}) => { res.writeHead(status, headers); res.end(JSON.stringify({ error: { message, type: 'x', code: status } })) }
      const keyBad = [...state.badKeys].some((k) => auth.includes(k))
      const keyLimited = [...state.limitedKeys].some((k) => auth.includes(k))
      if (state.mode === 'down') return req.socket.destroy()
      if (keyBad || state.mode === '401') return err(401, 'Invalid API key provided: gsk_abcdef123456789')
      if (keyLimited || state.mode === '429') return err(429, 'Rate limit reached for model. Please try again in 2s.', { 'Retry-After': '2' })
      if (state.mode === '429long') return err(429, 'Rate limit reached for model.', { 'Retry-After': '40' })
      if (state.mode === '500') return err(500, 'internal error')
      if (state.mode === '404') return err(404, 'model not found')
      const reply = (content, finish = 'stop') => { res.writeHead(200, { 'x-ratelimit-remaining-requests': '99', 'x-ratelimit-limit-requests': '100' }); res.end(JSON.stringify({ id: 'x', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: finish }] })) }
      if (state.mode === 'badjson') return reply('sorry, I cannot do that')
      if (state.mode === 'truncated') return reply('{"a":', 'length')
      if (state.mode === 'schema_bad') return reply('{"unexpected":true}')
      const obj = probe ? { ok: true } : build(user)
      return reply(JSON.stringify(obj))
    })
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, state, close: () => server.close() })))
}
module.exports = { start }
