import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { get, post } from './api'
import { useAuth } from './auth'
import { playChime, unlockAudio } from './chime'

export type Notice = { id: string; title: string; body?: string; message?: string; createdAt: string; seen: boolean; url?: string }
type Ctx = { items: Notice[]; unread: number; sheetOpen: boolean; setSheetOpen: (v: boolean) => void; markAllSeen: () => Promise<void>; refresh: () => void }
const C = createContext<Ctx>({ items: [], unread: 0, sheetOpen: false, setSheetOpen: () => undefined, markAllSeen: async () => undefined, refresh: () => undefined })
export const useNotify = () => useContext(C)

const POLL_MS = 25000
const key = (u: string) => `fluently_announced:${u}`
function readAnnounced(u: string): string[] { try { return JSON.parse(localStorage.getItem(key(u)) || '[]') } catch { return [] } }
function writeAnnounced(u: string, ids: string[]) { try { localStorage.setItem(key(u), JSON.stringify(ids.slice(-60))) } catch { /* ignore */ } }

/**
 * Checks for new admin messages (every 25 s while the app is open, when you come back to it, and when a push arrives),
 * shows a popup at the top and plays the chime for each message that has not been announced on this device yet.
 */
export function NotifyProvider({ children }: { children: ReactNode }) {
  const { username } = useAuth()
  const [items, setItems] = useState<Notice[]>([]), [unread, setUnread] = useState(0), [sheetOpen, setSheetOpen] = useState(false)
  const [popup, setPopup] = useState<Notice | null>(null), [extra, setExtra] = useState(0)
  const busy = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const refresh = useCallback(() => {
    if (!username || busy.current) return
    busy.current = true
    get('/api/notifications').then((j) => {
      const list: Notice[] = j.items || []
      setItems(list); setUnread(j.unread || 0)
      const done = readAnnounced(username)
      const fresh = list.filter((n) => !n.seen && !done.includes(n.id))
      if (fresh.length) {
        writeAnnounced(username, done.concat(fresh.map((n) => n.id)))
        setPopup(fresh[0]); setExtra(fresh.length - 1); playChime()
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => setPopup(null), 9000)
      }
    }).catch(() => undefined).finally(() => { busy.current = false })
  }, [username])

  useEffect(() => {
    refresh()
    const iv = setInterval(() => { if (document.visibilityState === 'visible') refresh() }, POLL_MS)
    const vis = () => { if (document.visibilityState === 'visible') refresh() }
    document.addEventListener('visibilitychange', vis); window.addEventListener('focus', refresh); window.addEventListener('online', refresh)
    const onSw = (e: MessageEvent) => { if (e.data && e.data.type === 'push') refresh() }
    navigator.serviceWorker?.addEventListener('message', onSw)
    // browsers only allow sound after a first touch
    const unlock = () => { unlockAudio(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock) }
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock)
    return () => {
      clearInterval(iv); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', refresh); window.removeEventListener('online', refresh)
      navigator.serviceWorker?.removeEventListener('message', onSw); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [refresh])

  const markAllSeen = useCallback(async () => {
    try { const j = await post('/api/notifications/seen', {}); setItems(j.items); setUnread(j.unread) } catch { /* ignore */ }
  }, [])
  const open = () => { setPopup(null); setSheetOpen(true); void markAllSeen() }
  return (
    <C.Provider value={{ items, unread, sheetOpen, setSheetOpen, markAllSeen, refresh }}>
      {children}
      {popup && createPortal(
        <div className="notice-pop" role="alert" aria-live="assertive">
          <button className="notice-card" onClick={open}>
            <span className="notice-ico" aria-hidden>🔔</span>
            <span className="grow"><b>{popup.title}</b><span className="notice-body">{popup.body || popup.message}</span>{extra > 0 && <span className="tiny muted">+{extra} more message{extra > 1 ? 's' : ''}</span>}</span>
          </button>
          <button className="notice-x" aria-label="Dismiss" onClick={() => setPopup(null)}>×</button>
        </div>, document.body)}
    </C.Provider>
  )
}
