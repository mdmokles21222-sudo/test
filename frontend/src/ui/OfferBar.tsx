import { useState } from 'react'
import { Link } from '../lib/router'
import { Offer, useExpired, useLeft, useOffer } from '../lib/offer'
import { useToast } from '../lib/toast'
import { copyText } from '../lib/copy'

const two = (n: number) => String(n).padStart(2, '0')

export function TimeLeft({ end }: { end: number }) {
  const t = useLeft(end)
  if (!t.total) return null
  return (
    <div className="tl" role="timer" aria-label={`${t.d} days ${t.h} hours ${t.m} minutes left`}>
      {([[t.d, 'days'], [t.h, 'hrs'], [t.m, 'min'], [t.s, 'sec']] as const).map(([v, l]) => <span key={l} aria-hidden="true"><b>{two(v)}</b><small>{l}</small></span>)}
    </div>
  )
}

export function Coupon({ code, label }: { code: string; label?: string }) {
  const { toast } = useToast()
  const [done, setDone] = useState(false)
  const copy = async () => {
    const ok = await copyText(code)
    setDone(ok)
    toast(ok ? `Coupon ${code} copied` : `Could not copy. Please type the code: ${code}`, ok ? 'good' : 'warn')
  }
  return (
    <div className="coupon">
      {label && <small>{label}</small>}
      <code>{code}</code>
      <button type="button" onClick={() => void copy()} aria-label={`Copy coupon ${code}`}>{done ? 'Copied ✓' : 'Copy'}</button>
    </div>
  )
}

/** The strip above the page. ✕ hides it until the tab is closed; an edited or new offer shows again. */
export function OfferBar({ offer, preview }: { offer: Offer; preview?: boolean }) {
  const key = `fluently_offer_closed:${offer.updated}`
  const [closed, setClosed] = useState(() => { if (preview) return false; try { return sessionStorage.getItem(key) === '1' } catch { return false } })
  const over = useExpired(offer.end)
  if (closed || over) return null
  const c = offer.cta
  return (
    <aside className={`offerbar th-${offer.theme}`} aria-label="Offer">
      <div className="offerbar-in">
        <div className="ob-head">
          {offer.discount && <span className="ob-off">{offer.discount}</span>}
          <b>{offer.title}</b>
          {offer.description && <span className="ob-desc">{offer.description}</span>}
        </div>
        {offer.countdown && <TimeLeft end={offer.end} />}
        {(offer.code || c) && <div className="ob-act">
          {offer.code && <Coupon code={offer.code} label={offer.couponText} />}
          {c && (c.url.startsWith('/') && !c.newTab
            ? <Link to={preview ? location.pathname + location.search : c.url} className="ob-cta">{c.text}</Link>
            : <a className="ob-cta" href={c.url} target={c.newTab ? '_blank' : undefined} rel="noopener noreferrer" onClick={(e) => preview && e.preventDefault()}>{c.text}</a>)}
        </div>}
        {!preview && <button type="button" className="ob-x" aria-label="Close offer" onClick={() => { setClosed(true); try { sessionStorage.setItem(key, '1') } catch { /* ignore */ } }}>✕</button>}
      </div>
    </aside>
  )
}

export function AccountOfferBar() {
  const o = useOffer()
  return o?.showAccount ? <OfferBar key={o.updated} offer={o} /> : null
}
