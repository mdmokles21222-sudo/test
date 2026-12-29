import { useCallback, useEffect, useState } from 'react'
import { get, patch, post, del } from '../lib/api'
import { Btn, Skeleton } from '../ui/kit'
import { fdate, fday } from './bits'

type U = { username: string; role: string; status: string; createdAt: string; lastLogin: string; lastSaved: string; trialEndsAt: string; subscriptionEndsAt: string; plan: string; totalPaid: number; resetPending: boolean
  summary: Record<string, string | number>; access: { status: string; daysLeft?: number | null; endsAt?: string }; devices: { device: string; since: string }[] }
type Stats = { total?: number; active?: number; disabled?: number; trial?: number; subscribed?: number; expired?: number; revenue?: number; avgProgress?: number; pendingPayments?: number }
const PER = 25
const tone = (s: string) => (s === 'subscribed' ? 'good' : s === 'expired' ? 'bad' : '')
const LABELS: [string, string][] = [['progressPct', 'Progress %'], ['daysCompleted', 'Days done'], ['lessonsCompleted', 'Lessons'], ['checkpointsDone', 'Checkpoints'], ['vocabWords', 'Words'], ['mockTests', 'Mocks'], ['latestMock', 'Latest mock'], ['streakDays', 'Streak'], ['targetBand', 'Target band'], ['examDate', 'Exam date'], ['planStart', 'Plan start']]

export function UsersTab({ say, stats, reloadStats, onMessage }: { say: (m: string, ok?: boolean) => void; stats: Stats | null; reloadStats: () => void; onMessage: (username: string) => void }) {
  const [q, setQ] = useState(''), [qq, setQq] = useState(''), [off, setOff] = useState(0)
  const [list, setList] = useState<U[] | null>(null), [total, setTotal] = useState(0), [open, setOpen] = useState('')
  useEffect(() => { const t = setTimeout(() => { setQq(q.trim()); setOff(0) }, 350); return () => clearTimeout(t) }, [q])
  const load = useCallback(async () => {
    try { const j = await get(`/api/admin/users?limit=${PER}&offset=${off}&q=${encodeURIComponent(qq)}`); setList(j.users); setTotal(j.total) } catch (e: any) { say(e.message, false); setList([]) }
  }, [off, qq, say])
  useEffect(() => { setList(null); load() }, [load])
  const tiles: [string, unknown][] = [['Users', stats?.total], ['Active', stats?.active], ['Trial', stats?.trial], ['Subscribed', stats?.subscribed], ['Expired', stats?.expired], ['Revenue', stats?.revenue], ['Avg progress', stats?.avgProgress !== undefined ? `${stats.avgProgress}%` : undefined]]
  return (
    <div className="stack">
      <div className="grid-tiles">{tiles.filter(([, v]) => v !== undefined).map(([k, v]) => <div key={k} className="card flat center"><div className="h2">{String(v)}</div><div className="tiny muted">{k}</div></div>)}</div>
      <div className="row gap"><input className="input grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search username" aria-label="Search users" /><Btn kind="outline" size="sm" onClick={() => { reloadStats(); load() }}>Refresh</Btn></div>
      {!list ? <><Skeleton h={64} /><Skeleton h={64} /></> : list.length === 0 ? <p className="muted center small">No users found.</p> : (
        <div className="stack-s">{list.map((u) => <UserRow key={u.username} u={u} open={open === u.username} toggle={() => setOpen(open === u.username ? '' : u.username)} say={say} reload={() => { load(); reloadStats() }} onMessage={onMessage} />)}</div>)}
      {total > PER && <div className="row between"><Btn kind="outline" size="sm" disabled={off === 0} onClick={() => setOff(Math.max(0, off - PER))}>Previous</Btn><span className="small muted">{off + 1}-{Math.min(total, off + PER)} of {total}</span><Btn kind="outline" size="sm" disabled={off + PER >= total} onClick={() => setOff(off + PER)}>Next</Btn></div>}
    </div>
  )
}

function UserRow({ u, open, toggle, say, reload, onMessage }: { u: U; open: boolean; toggle: () => void; say: (m: string, ok?: boolean) => void; reload: () => void; onMessage: (n: string) => void }) {
  const [days, setDays] = useState('30'), [endsAt, setEndsAt] = useState(''), [pw, setPw] = useState(''), [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); try { await fn(); say(ok); reload() } catch (e: any) { say(e.message, false) } finally { setBusy(false) } }
  const base = `/api/admin/users/${encodeURIComponent(u.username)}`
  return (
    <div className="card flat">
      <button className="row between gap" style={{ width: '100%', background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer' }} onClick={toggle} aria-expanded={open}>
        <span className="grow"><b>{u.username}</b> {u.status === 'disabled' && <span className="tag bad">disabled</span>} {u.role === 'admin' && <span className="tag">admin</span>}<br /><span className="tiny muted">Last login {fdate(u.lastLogin)}{u.summary.progressPct !== '' ? ` · ${u.summary.progressPct}% done` : ''}</span></span>
        <span className={`tag ${tone(u.access.status)}`}>{u.access.status}{u.access.daysLeft != null ? ` · ${u.access.daysLeft}d` : ''}</span>
      </button>
      {open && (
        <div className="stack-s" style={{ marginTop: 12 }}>
          <div className="tiny muted">Joined {fday(u.createdAt)} · Plan: {u.plan || '-'} · Paid: {u.totalPaid} · Trial ends {fday(u.trialEndsAt)} · Subscription ends {fday(u.subscriptionEndsAt)} · Last saved {fdate(u.lastSaved)}</div>
          <div className="grid-tiles">{LABELS.filter(([k]) => u.summary[k] !== '' && u.summary[k] !== undefined).map(([k, l]) => <div key={k} className="card soft center" style={{ padding: 8 }}><b>{String(u.summary[k])}</b><div className="tiny muted">{l}</div></div>)}</div>
          <div className="small"><b>Devices ({u.devices.length}):</b> {u.devices.length ? u.devices.map((d) => `${d.device} (since ${fdate(d.since)})`).join('; ') : 'none signed in'}</div>
          <div className="row gap wrap">
            <Btn size="sm" kind="outline" disabled={busy} onClick={() => run(() => patch(base, { status: u.status === 'active' ? 'disabled' : 'active' }), u.status === 'active' ? 'User disabled' : 'User enabled')}>{u.status === 'active' ? 'Disable' : 'Enable'}</Btn>
            <Btn size="sm" kind="outline" disabled={busy || !u.devices.length} onClick={() => run(() => del(`${base}/sessions`), 'Signed out of all devices')}>Sign out devices</Btn>
            <Btn size="sm" kind="outline" onClick={() => onMessage(u.username)}>Message</Btn>
            <Btn size="sm" kind="outline" disabled={busy} onClick={() => { if (confirm(`Make ${u.username} ${u.role === 'admin' ? 'a normal user' : 'an admin'}?`)) run(() => patch(base, { role: u.role === 'admin' ? 'user' : 'admin' }), 'Role changed') }}>{u.role === 'admin' ? 'Remove admin' : 'Make admin'}</Btn>
          </div>
          <div className="card soft stack-s"><b className="small">Subscription</b>
            <div className="row gap"><input className="input" style={{ width: 90 }} type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} aria-label="Days" />
              <Btn size="sm" disabled={busy} onClick={() => run(() => post(`${base}/subscription`, { action: 'extend', days: Number(days) }), `Added ${days} days`)}>Add days</Btn>
              <Btn size="sm" kind="outline" disabled={busy} onClick={() => run(() => post(`${base}/subscription`, { action: 'trial', days: Number(days) }), 'Trial extended')}>Extend trial</Btn></div>
            <div className="row gap"><input className="input" type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} aria-label="Subscription end date" /><Btn size="sm" kind="outline" disabled={busy || !endsAt} onClick={() => run(() => post(`${base}/subscription`, { action: 'set', endsAt }), 'End date set')}>Set end date</Btn></div>
            <Btn size="sm" kind="danger" disabled={busy} onClick={() => { if (confirm(`Remove all access for ${u.username}?`)) run(() => post(`${base}/subscription`, { action: 'revoke' }), 'Access removed') }}>Remove access</Btn></div>
          <div className="row gap"><input className="input" type="text" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (min 6)" aria-label="New password for user" /><Btn size="sm" disabled={busy || pw.length < 6} onClick={() => run(async () => { await post(`${base}/password`, { password: pw }); setPw('') }, 'Password changed')}>Set</Btn></div>
          <Btn size="sm" kind="danger" disabled={busy} onClick={() => { if (prompt(`Type ${u.username} to permanently delete this account:`) === u.username) run(() => del(base), 'User deleted') }}>Delete user</Btn>
        </div>
      )}
    </div>
  )
}
