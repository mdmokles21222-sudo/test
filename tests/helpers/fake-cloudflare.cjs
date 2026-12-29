'use strict'
// A fake Cloudflare Workers AI REST API, written from the official docs (native /ai/run, JSON mode, error codes).
// It is strict on purpose: it rejects the OpenAI-style json_schema wrapper that the old adapter used to send.
const http = require('http')

function start(build) {
  const state = { mode: 'ok', calls: [], badTokens: new Set(), limitedTokens: new Set(), accounts: ['acct-auto'], validAccounts: ['acct123', 'acct-auto', 'acct-two'] }
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', (d) => (body += d))
    req.on('end', () => {
      const url = new URL(req.url, 'http://x')
      res.setHeader('Content-Type', 'application/json')
      const send = (status, o, h = {}) => { res.writeHead(status, h); res.end(JSON.stringify(o)) }
      const cfErr = (status, code, message) => send(status, { result: null, success: false, errors: [{ code, message }], messages: [] })
      if (url.pathname === '/__mode') { const j = JSON.parse(body || '{}'); state.mode = j.mode; state.badTokens = new Set(j.badTokens || []); state.limitedTokens = new Set(j.limitedTokens || []); state.accounts = j.accounts || ['acct-auto']; return send(200, {}) }
      if (url.pathname === '/__calls') return send(200, state.calls)
      if (url.pathname === '/__reset') { state.calls.length = 0; return send(200, {}) }
      const auth = String(req.headers.authorization || '')
      const token = auth.replace(/^Bearer\s+/, '')
      if (state.mode === 'down') return req.socket.destroy()
      if (!auth.startsWith('Bearer ') || [...state.badTokens].some((t) => token.includes(t)) || state.mode === 'auth') return cfErr(403, 10000, 'Authentication error')
      if (url.pathname === '/accounts' && req.method === 'GET') { state.calls.push({ path: '/accounts', token }); return send(200, { result: state.accounts.map((id) => ({ id, name: id })), success: true, errors: [], messages: [] }) }
      const m = /^\/accounts\/([^/]+)\/ai\/run\/(.+)$/.exec(url.pathname)
      if (!m || req.method !== 'POST') return cfErr(404, 7000, 'No route for that URI')
      const [, account, model] = m
      let j = {}
      try { j = JSON.parse(body) } catch { return cfErr(400, 3003, 'Incomplete request') }
      const user = ((j.messages || []).find((x) => x.role === 'user') || {}).content || ''
      const probe = /Reply with exactly this JSON/.test(user)
      const rf = j.response_format
      const wrapped = !!(rf && rf.json_schema && (rf.json_schema.schema || rf.json_schema.name || 'strict' in rf.json_schema))
      state.calls.push({ path: url.pathname, token, account, model: decodeURIComponent(model), probe, format: rf && rf.type, wrapped, maxTokens: j.max_tokens, hasMessages: Array.isArray(j.messages), len: user.length })
      if (!state.validAccounts.includes(account)) return cfErr(403, 9109, 'Unauthorized to access requested resource')
      if (state.limitedTokens.size && [...state.limitedTokens].some((t) => token.includes(t)) || state.mode === 'daily') return cfErr(429, 3036, 'You have used up your daily free allocation of 10,000 neurons. Please upgrade to Cloudflare\'s Workers Paid plan if you would like to continue usage.')
      if (state.mode === 'capacity') return cfErr(429, 3040, 'Capacity temporarily exceeded, please try again.')
      if (state.mode === '500') return cfErr(500, 3001, 'Internal server error')
      if (state.mode === 'nomodel') return cfErr(400, 5007, 'No such model ' + model + ' or task')
      if (state.mode === 'plan') return cfErr(403, 5035, 'Model requires Workers Paid plan')
      if (rf && rf.type === 'json_schema' && wrapped) return cfErr(400, 5004, 'JSON Mode couldn\'t be met: json_schema must be a valid JSON Schema declaration')
      if (state.mode === 'badjson') return send(200, { result: { response: 'I cannot answer that.' }, success: true, errors: [], messages: [] })
      if (state.mode === 'empty') return send(200, { result: { response: '' }, success: true, errors: [], messages: [] })
      const obj = probe ? { ok: true } : build(user)
      // docs: in JSON mode the answer comes back as an object under result.response; otherwise as a string
      const response = rf && rf.type === 'json_schema' ? obj : JSON.stringify(obj)
      return send(200, { result: { response, usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } }, success: true, errors: [], messages: [] })
    })
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, state, close: () => server.close() })))
}
module.exports = { start }
