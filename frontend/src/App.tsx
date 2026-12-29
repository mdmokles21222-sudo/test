import { HomeBanner } from './ui/HomeBanner'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Router, useRouter } from './lib/router'
import { ToastProvider } from './lib/toast'
import { AuthProvider, useAuth } from './lib/auth'
import { BillingProvider, useBilling } from './lib/billing'
import { PlannerProvider, usePlanner } from './lib/planner'
import { NotifyProvider } from './lib/notify'
import { ScreenVisible } from './lib/visible'
import { dayNumber, clampDay } from './lib/plan'
import { computeStats, badgesFor } from './lib/game'
import { Header, BottomNav, AskPush } from './ui/Shell'
import { Celebrate, useCelebration, useGlobalRipple, Skeleton } from './ui/kit'
import { AuthScreen } from './screens/AuthScreen'
import { Today } from './screens/Today'
import { Progress } from './screens/Progress'
import { Roadmap } from './screens/Roadmap'
import { Lessons } from './screens/Lessons'
import { Vocab } from './screens/Vocab'
import { Journal } from './screens/Journal'
import { Resources } from './screens/Resources'
import { Strategy } from './screens/Strategy'
import { Subscribe } from './screens/Subscribe'
import { More } from './screens/More'
import { Speaking } from './screens/Speaking'
import { Writing } from './screens/Writing'
import { Reading } from './screens/Reading'
import { Listening } from './screens/Listening'

const Mock = lazy(() => import('./screens/Mock').then((m) => ({ default: m.Mock })))
const Landing = lazy(() => import('./screens/Landing').then((m) => ({ default: m.Landing })))
const Admin = lazy(() => import('./admin/Admin').then((m) => ({ default: m.Admin })))

const KEEP: Record<string, JSX.Element> = { '/writing': <Writing />, '/reading': <Reading />, '/listening': <Listening /> }

/** Writing, Reading and Listening stay mounted once opened, so a mis-tap on another tab never loses the essay, passage or exercise. */
function Routes() {
  const { path, go } = useRouter(), { isAdmin } = useAuth()
  const [opened, setOpened] = useState<string[]>([])
  useEffect(() => { if (KEEP[path] && !opened.includes(path)) setOpened((o) => [...o, path]) }, [path]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (isAdmin && path === '/subscribe') go('/', true) }, [isAdmin, path, go])
  return (
    <>
      {Object.keys(KEEP).filter((k) => opened.includes(k) || k === path).map((k) => <div key={k} hidden={k !== path}><ScreenVisible value={k === path}>{KEEP[k]}</ScreenVisible></div>)}
      {!KEEP[path] && <Other path={path} />}
    </>
  )
}

function Other({ path }: { path: string }) {
  const { isAdmin } = useAuth()
  switch (path) {
    case '/': return <Today />
    case '/progress': return <Progress />
    case '/roadmap': return <Roadmap />
    case '/lessons': return <Lessons />
    case '/vocab': return <Vocab />
    case '/journal': return <Journal />
    case '/resources': return <Resources />
    case '/strategy': return <Strategy />
    case '/subscribe': return isAdmin ? null : <Subscribe />
    case '/more': return <More />
    case '/speaking':
    case '/dania': return <Speaking />
    case '/mock': return <Suspense fallback={<Skeleton h={160} />}><Mock /></Suspense>
    case '/mock/listening': case '/mock/reading': case '/mock/writing': case '/mock/speaking':
      return <Suspense fallback={<Skeleton h={160} />}><Mock sub={path.slice(6)} /></Suspense>
    case '/admin': return <Suspense fallback={<Skeleton h={160} />}><Admin /></Suspense>
    default: return <Today />
  }
}

function BadgeWatcher() {
  const p = usePlanner(), cel = useCelebration()
  useEffect(() => {
    const key = 'fluently_badges_seen'
    let seen: string[] = []
    try { seen = JSON.parse(localStorage.getItem(key) || '[]') } catch { /* ignore */ }
    const earned = badgesFor(p.s, computeStats(p.s, clampDay(dayNumber(p.s.start)))).filter((b) => b.got)
    const fresh = earned.filter((b) => !seen.includes(b.id))
    if (!fresh.length) return
    try { localStorage.setItem(key, JSON.stringify(earned.map((b) => b.id))) } catch { /* ignore */ }
    if (seen.length) cel.fire(`New badge: ${fresh[0].title}`, fresh[0].hint)
  }, [p.s])
  return <Celebrate show={!!cel.c} title={cel.c?.title || ''} text={cel.c?.text || ''} onClose={cel.clear} />
}

function Locked() {
  const { path, go } = useRouter()
  useEffect(() => { if (path !== '/subscribe') go('/subscribe', true) }, [path, go])
  return <><AskPush /><Header minimal /><main className="page"><Subscribe /></main></>
}

/** Visitors see the index page at "/"; the installed app and ended sessions go straight to the login form. */
function SignedOut() {
  const { path, go } = useRouter()
  let ended = false, left = false
  try { ended = !!sessionStorage.getItem('auth_notice'); left = !!sessionStorage.getItem('logged_out') } catch { /* ignore */ }
  const installed = !left && window.matchMedia?.('(display-mode: standalone)').matches
  useEffect(() => { if (path === '/' && (ended || installed)) go('/login', true) }, [path, ended, installed, go])
  if (path !== '/') return <AuthScreen key={path === '/signup' ? 'up' : 'in'} start={path === '/signup' ? 'up' : 'in'} />
  if (ended || installed) return null
  return <Suspense fallback={<div className="page"><Skeleton h={220} /></div>}><Landing /></Suspense>
}

function Gate() {
  const { status } = useAuth(), { locked, settled } = useBilling()
  useGlobalRipple()
  const { path, go } = useRouter()
  useEffect(() => { if (status === 'in' && (path === '/login' || path === '/signup')) go('/', true) }, [status, path, go])
  if (status === 'loading') return <div className="page"><Skeleton h={120} /></div>
  if (status === 'out') return <SignedOut />
  if (locked) return <Locked />
  if (!settled) return <><Header /><main className="page"><Skeleton h={120} /></main></>
  return <PlannerProvider><NotifyProvider><AskPush /><Header /><main className="page"><Routes /></main><BottomNav /><BadgeWatcher /><HomeBanner /></NotifyProvider></PlannerProvider>
}

export default function App() {
  return <Router><ToastProvider><AuthProvider><BillingProvider><Gate /></BillingProvider></AuthProvider></ToastProvider></Router>
}
