import { useCallback, useEffect, useRef, useState } from 'react'
import { get } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useRouter } from '../lib/router'
import { useToast } from '../lib/toast'
import { PageTitle } from '../ui/Shell'
import { Skeleton } from '../ui/kit'
import { Cfg } from './bits'
import { UsersTab } from './UsersTab'
import { PaymentsTab } from './PaymentsTab'
import { BillingTab } from './BillingTab'
import { NotifyTab } from './NotifyTab'
import { BannerTab, PromoTab } from './OffersTab'
import { MocksTab } from './MocksTab'
import { BankTab } from './BankTab'
import { AiTab } from './AiTab'
import { ContactTab, SheetTab, BrandTab, SettingsTab } from './ConfigTabs'

const TABS = [['users', 'Users'], ['payments', 'Payments'], ['billing', 'Billing'], ['notify', 'Notifications'], ['banner', 'Banner & offer'], ['promo', 'Promo codes'], ['contact', 'Contact'], ['mocks', 'Mock tests'], ['bank', 'Content bank'], ['ai', 'AI'], ['sheet', 'Database'], ['brand', 'Branding'], ['settings', 'Settings']] as const
type Tab = (typeof TABS)[number][0]

export function Admin() {
  const { isAdmin } = useAuth(), { go } = useRouter(), { toast } = useToast()
  const [tab, setTab] = useState<Tab>('users'), [cfg, setCfg] = useState<Cfg | null>(null), [stats, setStats] = useState<any>(null), [prefill, setPrefill] = useState('')
  const say = useCallback((m: string, ok = true) => toast(m, ok ? 'good' : 'warn'), [toast])
  const loadStats = useCallback((force = false) => get(`/api/admin/stats${force ? '?refresh=1' : ''}`).then((j) => setStats(j.stats)).catch(() => undefined), [])
  useEffect(() => { if (!isAdmin) go('/', true) }, [isAdmin, go])
  useEffect(() => { if (!isAdmin) return; get('/api/admin/config').then((j) => setCfg(j)).catch((e) => say(e.message, false)); loadStats() }, [isAdmin, say, loadStats])
  const tabsRef = useRef<HTMLDivElement>(null)
  // mouse users: wheel scrolls the tab bar sideways, and you can drag it; the active tab is kept in view
  useEffect(() => {
    const el = tabsRef.current; if (!el) return
    const wheel = (e: WheelEvent) => { if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); el.scrollLeft += e.deltaY } }
    let down = false, sx = 0, sl = 0, moved = false
    const pd = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; down = true; moved = false; sx = e.clientX; sl = el.scrollLeft }
    const pm = (e: PointerEvent) => { if (!down) return; const dx = e.clientX - sx; if (Math.abs(dx) > 4) moved = true; el.scrollLeft = sl - dx }
    const pu = () => { down = false }
    const click = (e: MouseEvent) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false } }
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('pointerdown', pd); window.addEventListener('pointermove', pm); window.addEventListener('pointerup', pu); el.addEventListener('click', click, true)
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('pointerdown', pd); window.removeEventListener('pointermove', pm); window.removeEventListener('pointerup', pu); el.removeEventListener('click', click, true) }
  }, [isAdmin, cfg])
  useEffect(() => { tabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) }, [tab])
  if (!isAdmin) return null
  return (
    <div className="stack screen-in">
      <PageTitle title="Admin" sub={cfg ? `${cfg.brandName} · ${cfg.storage === 'sheet' ? 'database connected' : 'database NOT connected'}` : ' '} back="/more" />
      {cfg?.adminDefaultPassword && <button className="err" style={{ textAlign: 'left', border: 0, cursor: 'pointer' }} onClick={() => setTab('settings')}>You are still using the default admin password. Tap to change it.</button>}
      <div className="admin-tabs" role="tablist" ref={tabsRef}>{TABS.map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} className={`chip ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>{l}{id === 'payments' && !!stats?.pendingPayments && <span className="badge-n">{stats.pendingPayments}</span>}</button>)}</div>
      {tab === 'users' && <UsersTab say={say} stats={stats} reloadStats={() => loadStats(true)} onMessage={(u) => { setPrefill(u); setTab('notify') }} />}
      {tab === 'payments' && <PaymentsTab say={say} onChanged={() => loadStats(true)} />}
      {tab === 'billing' && <BillingTab say={say} />}
      {tab === 'notify' && <NotifyTab say={say} prefill={prefill} clearPrefill={() => setPrefill('')} />}
      {tab === 'banner' && <BannerTab say={say} />}
      {tab === 'promo' && <PromoTab say={say} />}
      {tab === 'mocks' && <MocksTab say={say} />}
      {tab === 'bank' && <BankTab say={say} />}
      {tab === 'ai' && <AiTab say={say} />}
      {!cfg && !['users', 'payments', 'billing', 'notify', 'mocks', 'bank', 'ai'].includes(tab) && <Skeleton h={160} />}
      {cfg && tab === 'contact' && <ContactTab cfg={cfg} setCfg={setCfg} say={say} />}
      {cfg && tab === 'sheet' && <SheetTab cfg={cfg} setCfg={setCfg} say={say} />}
      {cfg && tab === 'brand' && <BrandTab cfg={cfg} setCfg={setCfg} say={say} />}
      {cfg && tab === 'settings' && <SettingsTab cfg={cfg} setCfg={setCfg} say={say} />}
    </div>
  )
}
