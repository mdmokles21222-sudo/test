import { ReactNode, useCallback, useEffect, useState } from 'react'
import { useAuth } from '../lib/auth'
import { useBilling } from '../lib/billing'
import { useTheme } from '../lib/theme'
import { Link, useRouter } from '../lib/router'
import { usePlanner } from '../lib/planner'
import { get, post } from '../lib/api'
import { Icon } from './Icon'
import { Sheet, Btn } from './kit'
import { useNotify } from '../lib/notify'
import { AccountOfferBar } from './OfferBar'

function b64ToUint8(s: string) { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, (c) => c.charCodeAt(0)) }

/** Shows the browser's microphone question, then releases the microphone at once. */
async function askMic() {
  try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop()) } catch { /* the call screen explains a failure */ }
}

type PushState = 'checking' | 'unsupported' | 'off' | 'on' | 'blocked'
/** Notifications can only be switched ON from the app: it unsubscribes only to replace a registration made with an old key. */
function usePush(deps: unknown) {
  const [push, setPush] = useState<PushState>('checking'), [pushBusy, setPushBusy] = useState(false)
  const sync = useCallback(async (ask: boolean) => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setPush('unsupported')
    try {
      const permission = ask ? await Notification.requestPermission() : Notification.permission
      if (permission !== 'granted') return setPush(permission === 'denied' ? 'blocked' : 'off')
      const reg = await navigator.serviceWorker.ready
      let sub = await reg.pushManager.getSubscription()
      const { publicKey } = await get('/api/push/key')
      // a phone registered with an older server key can never receive a push again: register it afresh
      const used = sub?.options.applicationServerKey
      if (sub && used && new Uint8Array(used).join() !== b64ToUint8(publicKey).join()) { await sub.unsubscribe(); sub = null }
      if (!sub) {
        sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(publicKey) })
      }
      await post('/api/push/subscribe', { subscription: sub.toJSON() })
      setPush('on'); window.dispatchEvent(new Event('push-on'))
    } catch { setPush('off') }
  }, [])
  useEffect(() => {
    const check = () => { if (document.visibilityState === 'visible') void sync(false) }
    const done = () => setPush('on')
    check()
    document.addEventListener('visibilitychange', check); window.addEventListener('push-on', done)
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('push-on', done) }
  }, [sync, deps])
  // one tap asks for notifications first, then the microphone for voice calls
  async function enable() { setPushBusy(true); await sync(true); await askMic(); setPushBusy(false) }
  return { push, pushBusy, togglePush: enable }
}

/** A popup after login with its own Allow button, so the question never shares a tap with another action (such as starting a call). */
export function AskPush() {
  const { push, pushBusy, togglePush } = usePush('ask')
  const [closed, setClosed] = useState(false)
  const [needMic, setNeedMic] = useState(false)
  useEffect(() => { navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((p) => setNeedMic(p.state === 'prompt')).catch(() => undefined) }, [])
  const open = !closed && ((push === 'off' && Notification.permission === 'default') || (push === 'on' && needMic))
  return (
    <Sheet open={open} onClose={() => setClosed(true)} title="Turn on notifications and voice">
      <div className="stack-s">
        <p className="small muted">Get messages and offers even when the app is closed, and use your microphone for voice calls.</p>
        <Btn kind="accent" block loading={pushBusy} onClick={() => { void togglePush().then(() => setClosed(true)) }}>Turn on</Btn>
        <Btn kind="ghost" block onClick={() => setClosed(true)}>Not now</Btn>
      </div>
    </Sheet>
  )
}

/** Stays under the header until notifications are on (browsers need one tap from the user). */
function PushNudge() {
  const { push, pushBusy, togglePush } = usePush('nudge')
  const iosTab = push === 'unsupported' && /iPhone|iPad|iPod/.test(navigator.userAgent)
  if (push !== 'off' && push !== 'blocked' && !iosTab) return null
  return (
    <div className="banner soft"><Icon n="bell" size={18} /><span className="grow">{iosTab ? 'For notifications: Share, then Add to Home Screen, then open the app from there.' : push === 'blocked' ? 'Notifications are blocked. Allow them for this site in your browser settings.' : 'Turn on notifications to get messages from your teacher.'}</span>
      {push === 'off' && <button className="bold small" disabled={pushBusy} onClick={togglePush}>Turn on</button>}</div>
  )
}

function Bell() {
  const { items, unread, sheetOpen, setSheetOpen, markAllSeen } = useNotify()
  const { push, pushBusy, togglePush } = usePush(sheetOpen)
  function show() { setSheetOpen(true); if (unread) void markAllSeen() }
  return (
    <>
      <button className="icon-btn" onClick={show} aria-label={`Notifications${unread ? `, ${unread} new` : ''}`}><Icon n="bell" />{unread > 0 && <span className="nbadge">{unread > 9 ? '9+' : unread}</span>}</button>
      <Sheet open={sheetOpen} onClose={() => setSheetOpen(false)} title="Messages">
        <div className="stack-s">
          {push !== 'unsupported' && <div className="card soft row between gap"><div className="small"><b>Phone notifications</b><div className="muted tiny">{push === 'blocked' ? 'Blocked in your browser settings' : push === 'on' ? 'On for this device' : 'Get messages from your teacher on this phone'}</div></div>{push === 'off' && <Btn size="sm" loading={pushBusy} onClick={togglePush}>Turn on</Btn>}</div>}
          {items.length === 0 && <p className="muted small center" style={{ padding: 16 }}>No messages yet.</p>}
          {items.map((n) => (
            <div key={n.id} className="card flat"><div className="row between"><b className="small">{n.title}</b>{!n.seen && <span className="tag orange">new</span>}</div><p className="small muted" style={{ marginTop: 4, whiteSpace: 'pre-wrap' }}>{n.body || n.message}</p><p className="tiny muted" style={{ marginTop: 6 }}>{new Date(n.createdAt).toLocaleString()}</p></div>
          ))}
        </div>
      </Sheet>
    </>
  )
}

export function Header({ minimal = false }: { minimal?: boolean }) {
  const { brand, username, logout, isAdmin } = useAuth()
  const { dark, toggle } = useTheme()
  const { billing } = useBilling()
  return (
    <>
      <header className="hdr"><AccountOfferBar /><div className="hdr-in">
        <Link to="/" className="row gap-s" aria-label="Home" ><img className="logo" src={`/brand/logo.png?v=${brand.logoV}`} alt="" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} /><span className="brand">{brand.name}<small>@{username}</small></span></Link>
        <div className="grow" />
        {!minimal && <Link to="/progress" className="icon-btn" aria-label="Progress"><Icon n="chart" /></Link>}
        {!minimal && <Bell />}
        <button className="icon-btn" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}><Icon n={dark ? 'sun' : 'moon'} /></button>
        {!minimal && <Link to="/more" className="icon-btn" aria-label="More"><Icon n="grid" /></Link>}
        {minimal && <button className="icon-btn" onClick={() => logout()} aria-label="Log out"><Icon n="out" /></button>}
      </div></header>
      {!minimal && <PushNudge />}
      {!minimal && billing?.billingEnabled && !isAdmin && billing.status === 'trial' && billing.hasAccess && !isAdmin && (
        <div className="banner trial"><Icon n="star" size={18} /><span className="grow">Free trial: <b>{billing.daysLeft} day{billing.daysLeft === 1 ? '' : 's'} left</b></span><Link to="/subscribe" className="bold small">Subscribe</Link></div>
      )}
      {!minimal && billing?.billingEnabled && !isAdmin && billing.status === 'subscribed' && (billing.daysLeft ?? 99) <= 5 && (
        <div className="banner warn"><Icon n="info" size={18} /><span className="grow">Your plan ends in <b>{billing.daysLeft} day{billing.daysLeft === 1 ? '' : 's'}</b></span><Link to="/subscribe" className="bold small">Renew</Link></div>
      )}
    </>
  )
}

const TABS = [
  { to: '/', n: 'home', t: 'Home' }, { to: '/speaking', n: 'mic', t: 'Speaking' }, { to: '/writing', n: 'pen', t: 'Writing' },
  { to: '/mock', n: 'target', t: 'Mock' }, { to: '/reading', n: 'book', t: 'Reading' }, { to: '/listening', n: 'headphones', t: 'Listening' },
]
export function BottomNav() {
  const { path } = useRouter()
  return (
    <nav className="nav" aria-label="Main"><div className="nav-in">
      {TABS.map((t) => <Link key={t.to} to={t.to} className={`tap ${t.to === '/mock' ? 'mid' : ''} ${path === t.to || path.startsWith(t.to + '/') ? 'on' : ''}`} aria-current={path === t.to ? 'page' : undefined}><Icon n={t.n} size={23} /><span>{t.t}</span></Link>)}
    </div></nav>
  )
}

export function PageTitle({ title, sub, back, right }: { title: string; sub?: string; back?: string; right?: ReactNode }) {
  return (
    <div className="row gap between" style={{ marginBottom: 14 }}>
      <div className="row gap grow">{back && <Link to={back} className="icon-btn" aria-label="Back"><Icon n="left" /></Link>}<div className="grow"><h1 className="h1">{title}</h1>{sub && <p className="muted small">{sub}</p>}</div></div>{right}
    </div>
  )
}

export function CloudBadge() {
  const { cloud, syncNow } = usePlanner()
  const map = { connecting: ['cloud', 'Connecting...', ''], ready: ['cloud', 'Connected', 'good'], saving: ['refresh', 'Saving...', ''], saved: ['cloud', 'Saved' + (cloud.lastSaved ? ' ' + new Date(cloud.lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''), 'good'], error: ['cloudoff', 'Not saved', 'bad'] } as const
  const [icon, label, k] = map[cloud.state]
  return <button className={`tag ${k}`} style={{ border: 0, cursor: 'pointer', display: 'inline-flex', gap: 5, alignItems: 'center' }} onClick={syncNow} title={cloud.message || 'Tap to save now'}><Icon n={icon} size={13} />{label}</button>
}
