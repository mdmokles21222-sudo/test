'use strict'
// In-memory stand-in for the Google Apps Script database (same JSON protocol the app's SheetStore speaks).
const http = require('http')

function start() {
  const users = new Map()
  const states = new Map()
  const extra = new Map()
  const payments = []
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      let j = {}
      try { j = JSON.parse(body) } catch { /* ignore */ }
      const out = (o) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: true, ...o })) }
      const u = (j.username || '').toLowerCase()
      switch (j.action) {
        case 'rowList': return out({ rows: [...(extra.get(j.table) || new Map()).values()] })
        case 'rowPut': { const m = extra.get(j.table) || new Map(); m.set(j.row.id, j.row); extra.set(j.table, m); return out({}) }
        case 'rowDel': extra.get(j.table)?.delete(j.id); return out({})
        case 'ping': return out({ sheet: 'fake' })
        case 'getUser': return out({ user: users.get(u) || null })
        case 'createUser':
          if (users.has(u)) return out({ created: false })
          users.set(u, { username: u, passwordHash: j.passwordHash, role: 'user', status: 'active', createdAt: new Date().toISOString(), trialEndsAt: j.trialEndsAt || '', subscriptionEndsAt: '' })
          return out({ created: true })
        case 'updateUser': {
          const r = users.get(u); if (!r) return out({ updated: false })
          const p = j.patch || {}
          for (const k of Object.keys(p)) if (k !== 'clearResetPassword') r[k] = p[k]
          if (p.clearResetPassword) r.resetPassword = ''
          return out({ updated: true })
        }
        case 'touchLogin': return out({})
        case 'load': { const s = states.get(u); return out(s ? { state: s.state, savedAt: s.savedAt } : { state: null }) }
        case 'save': { const savedAt = new Date().toISOString(); states.set(u, { state: j.state, savedAt, summary: j.summary }); return out({ savedAt }) }
        case 'listUsers': {
          const q = String(j.q || '').toLowerCase(), all = [...users.values()].filter((x) => !q || x.username.includes(q))
          const off = Number(j.offset) || 0, lim = Number(j.limit) || 25
          return out({ users: all.slice(off, off + lim), total: all.length })
        }
        case 'deleteUser': { const had = users.delete(u); states.delete(u); return out({ deleted: had }) }
        case 'stats': {
          const now = Date.now(), r = { total: 0, active: 0, disabled: 0, avgProgress: 0, trial: 0, subscribed: 0, expired: 0, revenue: 0 }
          for (const x of users.values()) { r.total++; x.status === 'disabled' ? r.disabled++ : r.active++; const sub = Date.parse(x.subscriptionEndsAt), tr = Date.parse(x.trialEndsAt); if (sub > now) r.subscribed++; else if (isNaN(tr) || tr > now) r.trial++; else r.expired++; r.revenue += Number(x.totalPaid) || 0 }
          return out({ stats: r })
        }
        case 'addPayment': payments.push({ ...j.payment }); return out({})
        case 'getPayment': return out({ payment: payments.find((x) => x.id === j.id) || null })
        case 'updatePayment': { const x = payments.find((y) => y.id === j.id); if (!x) return out({ updated: false }); Object.assign(x, j.patch || {}); return out({ updated: true }) }
        case 'listPayments': return out({ payments: payments.filter((x) => (!j.status || x.status === j.status) && (!j.username || x.username === j.username)).slice(0, Number(j.limit) || 200) })
        case 'trxExists': return out({ exists: payments.some((x) => x.trxId === j.trxId) })
        case 'lookup': {
          const BN = { happy: 'সুখী', responsibility: 'দায়িত্ব', resilient: 'স্থিতিস্থাপক' }
          const w = String(j.word || ''), bn = /[\u0980-\u09FF]/.test(w)
          const rev = Object.fromEntries(Object.entries(BN).map(([k, v]) => [v, k]))
          return out({ ok: true, word: w, english: bn ? rev[w] || w : w, bangla: bn ? w : BN[w.toLowerCase()] || w, dict: null })
        }
        default: return out({})
      }
    })
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, users, states, close: () => server.close() })))
}

module.exports = { start }
