import { useCallback, useEffect, useState } from 'react'
import { get, post, del } from '../lib/api'
import { Btn, Skeleton } from '../ui/kit'
import { Field, Switch, fdate } from './bits'
import { RecipientPicker } from './RecipientPicker'

type N = { id: string; title: string; body: string; createdAt: string; to?: string[]; total: number | null; seen: { username: string; at: string }[]; unseenCount: number | null }

export function NotifyTab({ say, prefill, clearPrefill }: { say: (m: string, ok?: boolean) => void; prefill: string; clearPrefill: () => void }) {
  const [title, setTitle] = useState(''), [body, setBody] = useState(''), [push, setPush] = useState(true), [to, setTo] = useState<string[]>(prefill ? [prefill.toLowerCase()] : [])
  const [items, setItems] = useState<N[] | null>(null), [devices, setDevices] = useState(0), [busy, setBusy] = useState(false)
  useEffect(() => { if (prefill) setTo((t) => (t.includes(prefill.toLowerCase()) ? t : [...t, prefill.toLowerCase()])) }, [prefill])
  const load = useCallback(async () => { try { const j = await get('/api/admin/notifications'); setItems(j.items); setDevices(j.pushDevices) } catch (e: any) { say(e.message, false); setItems((old) => old || []) } }, [say])
  useEffect(() => {
    load()
    const iv = setInterval(() => { if (document.visibilityState === 'visible') load() }, 20000)
    return () => clearInterval(iv)
  }, [load])
  async function send() {
    setBusy(true)
    try {
      const list = to
      const j = await post('/api/admin/notifications', { title: title.trim(), body: body.trim(), push, to: list.length ? list : undefined })
      say(`Sent${push ? ` (phones: ${j.push.sent} delivered, ${j.push.failed} failed)` : ''}`); setTitle(''); setBody(''); setTo([]); clearPrefill(); load()
    } catch (e: any) { say(e.message, false) } finally { setBusy(false) }
  }
  return (
    <div className="stack">
      <div className="card stack-s"><h2 className="h2">Send a message</h2>
        <div className="stack-s" role="group" aria-labelledby="rp-label"><span id="rp-label" className="small bold" style={{ display: 'block' }}>To</span><span className="tiny muted" style={{ display: 'block' }}>Leave empty to send to everyone, or search and pick people (up to 50).</span><RecipientPicker value={to} onChange={setTo} /></div>
        <Field label="Title"><input className="input" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Message"><textarea className="textarea" rows={4} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
        <Switch on={push} onChange={setPush} label={`Also send to phones (${devices} registered)`} />
        <Btn kind="accent" block loading={busy} disabled={!title.trim() || !body.trim()} onClick={send}>Send</Btn></div>
      <h2 className="h2">Sent messages</h2>
      {!items ? <Skeleton h={80} /> : items.length === 0 ? <p className="muted small center">Nothing sent yet.</p> : items.map((n) => (
        <div key={n.id} className="card flat stack-s"><div className="row between gap"><b>{n.title}</b><Btn kind="ghost" size="sm" onClick={async () => { if (!confirm('Delete this message for everyone?')) return; try { await del(`/api/admin/notifications/${n.id}`); load() } catch (e: any) { say(e.message, false) } }}>Delete</Btn></div>
          <div className="small" style={{ whiteSpace: 'pre-wrap' }}>{n.body}</div>
          <div className="tiny muted">{fdate(n.createdAt)} · {n.to ? `to ${n.to.map((x) => '@' + x).join(', ')}` : 'everyone'} · seen by {n.seen.length}{n.total !== null ? ` of ${n.total}` : ''}</div>
          {n.to && <div className="stack-s small">{n.to.map((u) => { const s = n.seen.find((x) => x.username === u); return <div key={u}>{s ? `✓ @${u} · seen ${fdate(s.at)}` : `@${u} · not seen yet`}</div> })}</div>}</div>))}
    </div>
  )
}
