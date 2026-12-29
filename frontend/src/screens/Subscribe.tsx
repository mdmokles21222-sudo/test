import { ContactLinks } from '../ui/ContactLinks'
import { FormEvent, useEffect, useState } from 'react'
import { useBilling } from '../lib/billing'
import { useAuth } from '../lib/auth'
import { get, post } from '../lib/api'
import { PageTitle } from '../ui/Shell'
import { Btn, Skeleton } from '../ui/kit'
import { useToast } from '../lib/toast'
import { TimeLeft } from '../ui/OfferBar'
import { discounted, useOffer } from '../lib/offer'

type Pay = { id: string; planName: string; amount: number; method: string; trxId: string; status: string; createdAt: string; decidedNote?: string; grantedUntil?: string }
const STATUS: Record<string, string> = { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Rejected' }

/** Shown instead of the subscription screen while billing is switched off. */
export const FULL_ACCESS_TITLE = 'Everything is open for you'
export const FULL_ACCESS_TEXT = 'All lessons and practice are free to use right now. Enjoy learning!'
export function FullAccess() {
  return (
    <div className="stack screen-in">
      <PageTitle title="Free to use" sub="No payment needed right now" back="/more" />
      <div className="card center stack-s" role="status" style={{ padding: '28px 20px' }}>
        <h2 className="h2">{FULL_ACCESS_TITLE}</h2>
        <p className="muted">{FULL_ACCESS_TEXT}</p>
      </div>
    </div>
  )
}

export function Subscribe() {
  const { billing, refresh, locked } = useBilling(), { brand, username } = useAuth(), { toast } = useToast()
  const [plan, setPlan] = useState(''), [method, setMethod] = useState(''), [trx, setTrx] = useState(''), [num, setNum] = useState(''), [note, setNote] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [list, setList] = useState<Pay[] | null>(null)
  const [code, setCode] = useState(''), [deal, setDeal] = useState<{ code: string; percent: number } | null>(null), [codeMsg, setCodeMsg] = useState('')
  const check = (c: string) => { setCodeMsg(''); setDeal(null); post('/api/promo/check', { code: c }).then((j) => setDeal(j)).catch((e) => setCodeMsg(e.message)) }
  const apply = () => check(code)
  const live = useOffer(), offer = live?.showAccount && live.code && live.percent ? live : null
  const loadList = () => get('/api/billing/payments').then((j) => setList(j.payments || [])).catch(() => setList([]))
  const on = !!billing?.billingEnabled
  useEffect(() => { if (on) loadList() }, [on])
  useEffect(() => { if (billing) { setPlan((p) => p || billing.plans[1]?.id || billing.plans[0]?.id || ''); setMethod((m) => m || billing.methods[0]?.id || '') } }, [billing])
  if (!billing) return <div className="stack"><Skeleton h={90} /><Skeleton h={160} /></div>
  if (!billing.billingEnabled) return <FullAccess /> // billing is OFF: no plans, no payment details, no payment form
  const m = billing.methods.find((x) => x.id === method)
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await post('/api/billing/pay', { planId: plan, method, trxId: trx.trim(), senderNumber: num.trim(), note: note.trim(), promoCode: deal?.code }); toast('Sent! We will approve it soon.', 'good'); setTrx(''); setNum(''); setNote(''); await loadList(); refresh() }
    catch (x: any) { setErr(x?.message || 'Could not send. Try again.') } finally { setBusy(false) }
  }
  const status = billing.status === 'subscribed' ? `Active${billing.daysLeft != null ? ` · ${billing.daysLeft} days left` : ''}` : billing.status === 'trial' ? `Free trial${billing.daysLeft != null ? ` · ${billing.daysLeft} days left` : ''}` : billing.status === 'locked' ? 'Expired' : undefined
  return (
    <div className="stack screen-in">
      <PageTitle title="Subscription" sub={status} back={locked ? undefined : '/more'} />
      {(billing.status === 'trial' || billing.status === 'subscribed' || billing.status === 'locked') && (() => {
        const days = billing.status === 'locked' ? 0 : billing.daysLeft
        const end = billing.endsAt ? new Date(billing.endsAt) : null
        return <div className="card center days-card" role="status">
          <span className="small muted">{billing.status === 'trial' ? 'Free trial' : billing.status === 'subscribed' ? 'Your plan' : 'Your access has ended'}</span>
          {days != null && <><b className={days <= 5 ? 'low' : ''}>{days}</b><span className="bold">day{days === 1 ? '' : 's'} left</span></>}
          {end && !isNaN(end.getTime()) && <span className="tiny muted">{billing.status === 'locked' ? 'Ended on' : 'Ends on'} {end.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
        </div>
      })()}
      {locked && <div className="card" style={{ background: 'var(--warn-soft)' }}><b>Your access has ended.</b><p className="small muted">Choose a plan below. Your progress is safe and will be here when you are back.</p></div>}
      {offer && offer.countdown && <div className="offer-card"><div><b>Offer ends in</b><span>{offer.title}</span></div><TimeLeft end={offer.end} /></div>}
      <div className="stack-s"><h2 className="h2">1. Choose a plan</h2><div className="grid2">{billing.plans.map((p) => { const pct = deal?.percent || 0; return <button key={p.id} type="button" className={`card tap plan ${plan === p.id ? 'sel' : ''}`} onClick={() => setPlan(p.id)} style={{ textAlign: 'left', cursor: 'pointer' }}>{!!pct && <span className="off-badge">{pct}% OFF</span>}<b>{p.name}</b>{!!pct && <s className="tiny muted was">{p.price} {billing.currency}</s>}<div className="h2">{pct ? discounted(p.price, pct) : p.price} {billing.currency}</div><div className="tiny muted">{p.days} days</div></button> })}</div></div>
      {offer && <div className="ticket"><span className="ticket-off">{offer.percent}% OFF</span><div className="grow"><b>{offer.code}</b><div className="tiny muted">{offer.couponText || offer.description || 'Limited time discount'}</div></div><Btn size="sm" type="button" kind={deal?.code === offer.code ? 'outline' : 'primary'} disabled={deal?.code === offer.code} onClick={() => { setCode(offer.code); check(offer.code) }}>{deal?.code === offer.code ? 'Applied ✓' : 'Apply'}</Btn></div>}
      <form className="stack" onSubmit={submit}>
        <div className="card stack-s"><div className="row gap"><input className="input grow" value={code} onChange={(e) => { setCode(e.target.value); setDeal(null); setCodeMsg('') }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (code.trim()) apply() } }} placeholder="Promo code (optional)" aria-label="Promo code" maxLength={24} />
          {deal ? <Btn type="button" kind="danger" aria-label="Remove promo code" onClick={() => { setDeal(null); setCode('') }}>✕</Btn> : <Btn type="button" kind="outline" disabled={!code.trim()} onClick={apply}>Apply</Btn>}</div>
          {deal && (() => { const full = billing.plans.find((x) => x.id === plan)?.price || 0; return <div className="promo-ok" role="status"><b>🎉 {deal.code} applied: {deal.percent}% off</b><div><s>{full}</s> <strong>{Math.max(1, Math.round(full * (100 - deal.percent) / 100))} {billing.currency}</strong></div><span className="tiny">Send only this amount.</span></div> })()}
          {codeMsg && <div className="err" role="alert">{codeMsg}</div>}</div>
        <div className="stack-s"><h2 className="h2">2. Send the money</h2><div className="scroll-x">{billing.methods.map((x) => <button type="button" key={x.id} className={`chip ${method === x.id ? 'on' : ''}`} onClick={() => setMethod(x.id)}>{x.label}</button>)}</div>
          {m && <div className="card soft stack-s">{m.image && <img src={m.image} alt="Bangla QR code" style={{ display: 'block', width: '100%', maxWidth: 320, height: 'auto', margin: '0 auto', borderRadius: 12 }} />}{m.fields.map((f) => <div key={f.label} className="row between gap"><div><div className="tiny muted">{f.label}</div><b>{f.value}</b></div><Btn size="sm" kind="outline" type="button" onClick={() => { navigator.clipboard?.writeText(f.value).then(() => toast('Copied', 'good')).catch(() => undefined) }}>Copy</Btn></div>)}</div>}
          {billing.instructions && <p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{billing.instructions}</p>}</div>
        <div className="stack-s"><h2 className="h2">3. Tell us the Transaction ID</h2>
          <input className="input" value={trx} onChange={(e) => setTrx(e.target.value)} placeholder="Transaction ID (TrxID)" aria-label="Transaction ID" required minLength={6} maxLength={40} />
          <input className="input" value={num} onChange={(e) => setNum(e.target.value)} placeholder={method === 'banglaqr' ? 'Number or app you paid from (optional)' : 'Number you sent from (bKash/Nagad)'} aria-label="Sender number" inputMode="tel" />
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note" maxLength={200} />
          {err && <div className="err" role="alert">{err}</div>}<Btn type="submit" block loading={busy} kind="accent">Send for approval</Btn></div>
      </form>
      <h2 className="h2">Your payments</h2>
      {!list ? <Skeleton h={60} /> : list.length === 0 ? <p className="small muted">No payments yet.</p> : <div className="stack-s">{list.map((p) => <div key={p.id} className="card flat"><div className="row between"><b>{p.planName} · {p.amount}</b><span className={`tag ${p.status === 'approved' ? 'good' : p.status === 'rejected' ? 'bad' : ''}`}>{STATUS[p.status] || p.status}</span></div><div className="tiny muted">{p.method} · {p.trxId} · {new Date(p.createdAt).toLocaleDateString('en-GB')}</div>{p.decidedNote && <div className="tiny">{p.decidedNote}</div>}</div>)}</div>}
      <ContactLinks whatsapp={brand.contact.whatsapp} facebook={brand.contact.facebook} label="Questions about paying? Message us" message={`Hello Fluently! I have a question about my subscription.${username ? ` My username is ${username}.` : ''}`} />
    </div>
  )
}
