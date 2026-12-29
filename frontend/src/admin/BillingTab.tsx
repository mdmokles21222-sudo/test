import { useEffect, useState } from 'react'
import { get, put } from '../lib/api'
import { Btn, Skeleton } from '../ui/kit'
import { Field, Switch } from './bits'

type Plan = { id: string; name: string; days: number | string; price: number | string }
type B = { enabled: boolean; trialDays: number | string; currency: string; plans: Plan[]; bkash: { number: string }; nagad: { number: string }; banglaQr: { name: string; image: string }; bank: { bankName: string; accountName: string; accountNumber: string; routingNumber: string; branch: string }; instructions: string }

// PNG keeps the QR sharp; a large photo falls back to JPEG
async function readQr(file: File) {
  const im = await createImageBitmap(file), k = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas')
  c.width = Math.round(im.width * k); c.height = Math.round(im.height * k)
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height)
  const png = c.toDataURL('image/png')
  return png.length < 700000 ? png : c.toDataURL('image/jpeg', 0.9)
}

export function BillingTab({ say }: { say: (m: string, ok?: boolean) => void }) {
  const [b, setB] = useState<B | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { get('/api/admin/billing').then((j) => setB(j.billing)).catch((e) => say(e.message, false)) }, [say])
  if (!b) return <Skeleton h={200} />
  const set = (p: Partial<B>) => setB({ ...b, ...p })
  const setPlan = (i: number, p: Partial<Plan>) => set({ plans: b.plans.map((x, k) => (k === i ? { ...x, ...p } : x)) })
  async function save() { setBusy(true); try { const j = await put('/api/admin/billing', b); setB(j.billing); say('Billing saved') } catch (e: any) { say(e.message, false) } finally { setBusy(false) } }
  return (
    <div className="stack">
      <Switch on={b.enabled} onChange={(v) => set({ enabled: v })} label="Charge for access (when off, everyone has free access)" />
      <Field label="Free trial days" hint="New accounts get this many days. 0 means no trial."><input className="input" type="number" min={0} max={365} value={b.trialDays} onChange={(e) => set({ trialDays: e.target.value })} /></Field>
      <div className="card stack-s"><h2 className="h2">Plans <span className="small muted">({b.currency})</span></h2>
        {b.plans.map((p, i) => <div key={p.id + i} className="row gap wrap"><input className="input grow" style={{ minWidth: 120 }} value={p.name} onChange={(e) => setPlan(i, { name: e.target.value })} placeholder="Name" aria-label={`Plan ${i + 1} name`} /><input className="input" style={{ width: 80 }} type="number" value={p.days} onChange={(e) => setPlan(i, { days: e.target.value })} aria-label={`Plan ${i + 1} days`} placeholder="Days" /><input className="input" style={{ width: 90 }} type="number" value={p.price} onChange={(e) => setPlan(i, { price: e.target.value })} aria-label={`Plan ${i + 1} price`} placeholder="Price" /><Btn kind="ghost" size="sm" disabled={b.plans.length <= 1} onClick={() => set({ plans: b.plans.filter((_, k) => k !== i) })}>Remove</Btn></div>)}
        <Btn kind="outline" size="sm" disabled={b.plans.length >= 6} onClick={() => set({ plans: [...b.plans, { id: '', name: '', days: 30, price: 0 }] })}>Add plan</Btn></div>
      <div className="card stack-s"><h2 className="h2">Where students pay</h2>
        <Field label="bKash number"><input className="input" inputMode="tel" value={b.bkash.number} onChange={(e) => set({ bkash: { number: e.target.value } })} /></Field>
        <Field label="Nagad number"><input className="input" inputMode="tel" value={b.nagad.number} onChange={(e) => set({ nagad: { number: e.target.value } })} /></Field>
        <Field label="Bangla QR image" hint="Upload your merchant QR, then press Save billing. Without an image it is not shown to students."><input type="file" accept="image/png,image/jpeg" onChange={(e) => { const f = e.target.files?.[0]; if (f) readQr(f).then((image) => set({ banglaQr: { ...b.banglaQr, image } })).catch(() => say('Could not read the image.', false)) }} /></Field>
        {b.banglaQr.image && <div className="stack-s"><img src={b.banglaQr.image} alt="Bangla QR" style={{ maxWidth: 220, borderRadius: 12 }} /><Btn size="sm" kind="danger" onClick={() => set({ banglaQr: { name: '', image: '' } })}>Remove QR</Btn></div>}
        {(['bankName', 'accountName', 'accountNumber', 'routingNumber', 'branch'] as const).map((k) => <Field key={k} label={{ bankName: 'Bank name', accountName: 'Account name', accountNumber: 'Account number', routingNumber: 'Routing number', branch: 'Branch' }[k]}><input className="input" value={b.bank[k]} onChange={(e) => set({ bank: { ...b.bank, [k]: e.target.value } })} /></Field>)}
        <Field label="Instructions shown to students" hint="Up to 600 characters."><textarea className="textarea" rows={3} maxLength={600} value={b.instructions} onChange={(e) => set({ instructions: e.target.value })} /></Field></div>
      <Btn kind="accent" size="lg" block loading={busy} onClick={save}>Save billing</Btn>
    </div>
  )
}
