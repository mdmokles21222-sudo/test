import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react'
import { get } from './api'
import { useAuth } from './auth'

export type Plan = { id: string; name: string; days: number; price: number }
export type Method = { id: string; label: string; image?: string; fields: { label: string; value: string }[] }
export type Billing = {
  billingEnabled: boolean; status: string; hasAccess: boolean; endsAt?: string; daysLeft?: number
  trialDays: number; currency: string; plans: Plan[]; methods: Method[]; instructions: string
}
type Ctx = { billing: Billing | null; locked: boolean; settled: boolean; refresh: () => Promise<void> }
const C = createContext<Ctx>({ billing: null, locked: false, settled: false, refresh: async () => undefined })

export function BillingProvider({ children }: { children: ReactNode }) {
  const [billing, setBilling] = useState<Billing | null>(null)
  const [forced, setForced] = useState(false)
  const [settled, setSettled] = useState(false)
  const { status } = useAuth()
  const refresh = useCallback(async () => {
    try { const j = await get<Billing>('/api/billing/status'); setBilling(j); setForced(false) } catch { /* keep the old value; the server still enforces access */ } finally { setSettled(true) }
  }, [])
  useEffect(() => { if (status === 'in') refresh(); else { setBilling(null); setSettled(false) } }, [status, refresh])
  useEffect(() => {
    const on = () => setForced(true)
    window.addEventListener('billing:locked', on)
    return () => window.removeEventListener('billing:locked', on)
  }, [])
  // the admin can switch billing on or off at any time: re-read it when the student comes back to the app, and every minute while locked, so a lock never outlives a billing change
  useEffect(() => {
    if (status !== 'in') return
    const vis = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', vis); window.addEventListener('focus', vis)
    return () => { document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', vis) }
  }, [status, refresh])
  const locked = forced || (!!billing && billing.billingEnabled && !billing.hasAccess)
  useEffect(() => {
    if (!locked) return
    const t = window.setInterval(refresh, 60000)
    return () => window.clearInterval(t)
  }, [locked, refresh])
  return <C.Provider value={{ billing, locked, settled, refresh }}>{children}</C.Provider>
}
export const useBilling = () => useContext(C)
