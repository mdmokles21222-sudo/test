import { useCallback, useEffect, useState } from 'react'
import { get, post } from '../lib/api'
import { Btn, Skeleton } from '../ui/kit'
import { fdate } from './bits'

type P = { id: string; username: string; planName: string; amount: number; days: number; method: string; trxId: string; senderNumber: string; note: string; status: string; createdAt: string; decidedAt: string; decidedNote: string; grantedUntil: string }
const FILTERS = ['pending', 'approved', 'rejected', 'all'] as const

export function PaymentsTab({ say, onChanged }: { say: (m: string, ok?: boolean) => void; onChanged: () => void }) {
  const [f, setF] = useState<(typeof FILTERS)[number]>('pending'), [list, setList] = useState<P[] | null>(null), [cur, setCur] = useState('BDT')
  const load = useCallback(async () => { try { const j = await get(`/api/admin/payments${f === 'all' ? '' : `?status=${f}`}`); setList(j.payments); setCur(j.currency) } catch (e: any) { say(e.message, false); setList([]) } }, [f, say])
  useEffect(() => { setList(null); load() }, [load])
  return (
    <div className="stack">
      <div className="seg" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>{FILTERS.map((x) => <button key={x} className={f === x ? 'on' : ''} onClick={() => setF(x)}>{x[0].toUpperCase() + x.slice(1)}</button>)}</div>
      {!list ? <Skeleton h={110} /> : list.length === 0 ? <p className="muted center small">No {f === 'all' ? '' : f} payments.</p> : <div className="stack-s">{list.map((p) => <Row key={p.id} p={p} cur={cur} say={say} done={() => { load(); onChanged() }} />)}</div>}
    </div>
  )
}

function Row({ p, cur, say, done }: { p: P; cur: string; say: (m: string, ok?: boolean) => void; done: () => void }) {
  const [days, setDays] = useState(String(p.days)), [reason, setReason] = useState(''), [busy, setBusy] = useState(false)
  const run = async (path: string, body: unknown, ok: string) => { setBusy(true); try { await post(`/api/admin/payments/${p.id}/${path}`, body); say(ok); done() } catch (e: any) { say(e.message, false); done() } finally { setBusy(false) } }
  return (
    <div className="card flat stack-s">
      <div className="row between gap"><b>{p.username}</b><span className={`tag ${p.status === 'approved' ? 'good' : p.status === 'rejected' ? 'bad' : ''}`}>{p.status}</span></div>
      <div className="small">{p.planName} · <b>{p.amount} {cur}</b> · {p.days} days · {p.method}</div>
      <div className="small muted">TrxID <b style={{ color: 'var(--fg)' }}>{p.trxId}</b>{p.senderNumber && ` · from ${p.senderNumber}`}</div>
      {p.note && <div className="small">Note: {p.note}</div>}
      <div className="tiny muted">Sent {fdate(p.createdAt)}{p.decidedAt && ` · decided ${fdate(p.decidedAt)}`}{p.grantedUntil && ` · access until ${fdate(p.grantedUntil)}`}{p.decidedNote && ` · "${p.decidedNote}"`}</div>
      {p.status === 'pending' && (
        <div className="stack-s">
          <div className="row gap"><input className="input" style={{ width: 90 }} type="number" min={1} value={days} onChange={(e) => setDays(e.target.value)} aria-label="Days to grant" /><Btn kind="accent" disabled={busy} onClick={() => run('approve', { days: Number(days) }, 'Approved. The student was notified.')}>Approve</Btn></div>
          <div className="row gap"><input className="input grow" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="Reason (optional)" aria-label="Reject reason" /><Btn kind="danger" disabled={busy} onClick={() => run('reject', { reason }, 'Rejected. The student was notified.')}>Reject</Btn></div>
        </div>
      )}
    </div>
  )
}
