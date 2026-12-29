import { useEffect, useState } from 'react'
import { get } from './api'

export type Cta = { text: string; url: string; newTab: boolean }
export type Offer = {
  title: string; description: string; discount: string; percent: number; code: string; couponText: string
  cta: Cta | null; theme: string; countdown: boolean; end: number; showHome: boolean; showAccount: boolean; updated: number
}
export type Banner = { id: string; title?: string; text?: string; image?: string; buttonText?: string; buttonLink?: string; end?: number }
export type OfferReply = { now: number; offer: Offer | null; next: number }
export type HomeData = OfferReply & { banners: Banner[]; billing: { currency: string; trialDays: number; plans: { id: string; name: string; days: number; price: number }[] } | null }

// The countdown uses the server's clock, so a phone with a wrong date still shows the right time left.
let skew = 0
export const syncClock = (now: number) => { if (now) skew = now - Date.now() }
export const serverNow = () => Date.now() + skew
/** Same rounding as the server, which always has the final say on the price. */
export const discounted = (price: number, percent: number) => Math.max(1, Math.round((price * (100 - percent)) / 100))

const split = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000))
  return { total: s, d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 }
}

/** Ticks every second until the target passes. Use it only in the small component that prints the time. */
export function useLeft(end: number) {
  const [now, setNow] = useState(serverNow)
  useEffect(() => {
    setNow(serverNow())
    if (!end || end <= serverNow()) return
    const t = window.setInterval(() => { const n = serverNow(); setNow(n); if (n >= end) window.clearInterval(t) }, 1000)
    return () => window.clearInterval(t)
  }, [end])
  return split(end - now)
}

/** True once the end time has passed. Renders only that one time, not every second. */
export function useExpired(end: number) {
  const [, again] = useState(0)
  const over = !!end && serverNow() >= end
  useEffect(() => {
    if (!end || serverNow() >= end) return
    const t = window.setTimeout(() => again((n) => n + 1), Math.min(end - serverNow() + 50, 2 ** 31 - 1))
    return () => window.clearTimeout(t)
  }, [end])
  return over
}

// All offer views share one request. It is repeated every minute, when the app comes back to the front and at the
// moment a scheduled offer begins, so changes made in Admin reach pages that are already open.
let current: Offer | null = null, timer = 0, startTimer = 0
const subs = new Set<(o: Offer | null) => void>()
export function takeOffer(j: OfferReply) {
  syncClock(j.now)
  current = j.offer
  subs.forEach((f) => f(current))
  window.clearTimeout(startTimer)
  const wait = j.next - serverNow()
  if (j.next && wait < 3600e3) startTimer = window.setTimeout(load, Math.max(500, wait + 250))
}
function load() { if (document.visibilityState === 'visible') get<OfferReply>('/api/public/offer').then(takeOffer).catch(() => undefined) }
export const reloadOffer = load
export function useOffer() {
  const [offer, set] = useState(current)
  useEffect(() => {
    subs.add(set); set(current)
    if (subs.size === 1) { load(); timer = window.setInterval(load, 60000); document.addEventListener('visibilitychange', load) }
    return () => { subs.delete(set); if (!subs.size) { window.clearInterval(timer); window.clearTimeout(startTimer); document.removeEventListener('visibilitychange', load) } }
  }, [])
  return offer
}
