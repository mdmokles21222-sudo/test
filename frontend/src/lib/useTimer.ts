import { useCallback, useEffect, useRef, useState } from 'react'
import { playChime } from './chime'

/** A countdown that survives tab switches and reloads: only the end time is stored, never a ticking number. */
export function useTimer(key: string, onDone?: () => void) {
  const read = () => { try { return Number(localStorage.getItem(key)) || 0 } catch { return 0 } }
  const [end, setEnd] = useState(read), [now, setNow] = useState(Date.now)
  const done = useRef(onDone); done.current = onDone
  useEffect(() => { setEnd(read()); setNow(Date.now()) }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const start = useCallback((secs: number) => { const e = Date.now() + secs * 1000; setEnd(e); setNow(Date.now()); try { localStorage.setItem(key, String(e)) } catch { /* ignore */ } }, [key])
  const stop = useCallback(() => { setEnd(0); try { localStorage.removeItem(key) } catch { /* ignore */ } }, [key])
  useEffect(() => {
    if (!end) return
    const tick = () => { const t = Date.now(); setNow(t); if (t >= end) { clearInterval(id); if (t - end < 5000) { playChime(true); done.current?.() } } }
    const id = window.setInterval(tick, 500)
    tick()
    return () => clearInterval(id)
  }, [end])
  const left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : 0
  return { left, running: !!end && left > 0, finished: !!end && left === 0, start, stop }
}
