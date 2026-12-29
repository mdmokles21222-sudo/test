import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, ReactNode } from 'react'
import { get, put } from './api'
import { useAuth } from './auth'
import { ymd, blocksFor } from './plan'

// The state shape is kept exactly as the old app wrote it, so existing students keep all their progress.
export type Mock = { L: number; R: number; W: number; S: number; o: number; d: string }
export type VocabItem = { w: string; m: string; s: string; d: string }
export type WritingRecord = { d: string; task: 1 | 2; overall: number; words: number }
export type PlannerState = {
  start: string; mult: number; target: number; exam: string
  days: Record<number, boolean>; sess: Record<number, Record<number, boolean>>; wk: Record<string, boolean>
  lessons: number[]; checkpoints: number[]; vocab: VocabItem[]; mocks: Mock[]
  notes: Record<string, string>; streakDates: string[]; checklist: Record<string, boolean>
  writing?: WritingRecord[] // added by the new app; old app ignores unknown keys
  readings?: { d: string; wpm: number; score: number; total: number }[]
  listenings?: { d: string; correct: number; total: number }[]
}
export type Cloud = { state: 'connecting' | 'ready' | 'saving' | 'saved' | 'error'; message?: string; lastSaved?: string }

export const defaultState = (): PlannerState => ({
  start: ymd(new Date()), mult: 1, target: 6, exam: '', days: {}, sess: {}, wk: {}, lessons: [], checkpoints: [], vocab: [], mocks: [],
  notes: {}, streakDates: [], checklist: {}, writing: [], readings: [], listenings: [],
})
const LS = (u: string) => `ielts_planner_v2:${u}`
const DIRTY = (u: string) => `ielts_planner_dirty:${u}`
const markDirty = (u: string, on: boolean) => { try { on ? localStorage.setItem(DIRTY(u), '1') : localStorage.removeItem(DIRTY(u)) } catch { /* ignore */ } }
const isDirty = (u: string) => { try { return localStorage.getItem(DIRTY(u)) === '1' } catch { return false } }
const LEGACY = 'ielts_allinone_v1'
const readLocal = (u: string): PlannerState | null => { try { const t = localStorage.getItem(LS(u)); if (t) return { ...defaultState(), ...JSON.parse(t) } } catch { /* ignore */ } return null }
const readLegacy = (): PlannerState | null => {
  try { const t = localStorage.getItem(LEGACY); if (!t) return null; const j = JSON.parse(t); if (!j || typeof j !== 'object') return null; localStorage.removeItem(LEGACY); return { ...defaultState(), ...j } } catch { return null }
}
const stable = (o: unknown) => JSON.stringify(o, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((a: any, k) => ((a[k] = v[k]), a), {}) : v))

export type Planner = {
  s: PlannerState; cloud: Cloud
  toggleDay(day: number): boolean; toggleBlock(day: number, idx: number): { dayDone: boolean }
  toggleWeekCheck(key: string): void; toggleLesson(i: number): void; toggleCheckpoint(i: number): void
  addVocab(v: Omit<VocabItem, 'd'>): void; delVocab(i: number): void; addMock(m: Omit<Mock, 'd' | 'o'>, o: number): void; delMock(i: number): void
  saveNote(date: string, text: string): void; update(p: Partial<PlannerState>): void
  addWriting(r: Omit<WritingRecord, 'd'>): void; addReading(r: { wpm: number; score: number; total: number }): void; addListening(r: { correct: number; total: number }): void
  exportJson(): void; importJson(text: string): boolean; syncNow(): void
}
const Ctx = createContext<Planner | null>(null)

export function PlannerProvider({ children }: { children: ReactNode }) {
  const { username, logout } = useAuth()
  const [s, setS] = useState<PlannerState>(() => readLocal(username) ?? defaultState())
  const [cloud, setCloud] = useState<Cloud>({ state: 'connecting' })
  const [ready, setReady] = useState(false)
  const [loadErr, setLoadErr] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const loaded = useRef(false), skipSave = useRef(true), dirty = useRef(false), saving = useRef(false)
  const cur = useRef(s); cur.current = s

  useEffect(() => { try { localStorage.setItem(LS(username), JSON.stringify(s)) } catch { /* ignore */ } }, [s, username])

  // first load from the cloud (local copy is shown instantly, cloud wins when it has data)
  useEffect(() => {
    let live = true
    setLoadErr(null); setCloud({ state: 'connecting' })
    get('/api/planner/state').then((r) => {
      if (!live) return
      loaded.current = true
      if (r.state && isDirty(username) && readLocal(username)) {
        // changes made on this device never reached the cloud (app closed too fast, or offline): keep them and push them now
        setCloud({ state: 'saving' }); dirty.current = true
        put('/api/planner/state', { state: cur.current }).then((x) => { dirty.current = false; markDirty(username, false); setCloud({ state: 'saved', lastSaved: x.savedAt }) }).catch(() => setCloud({ state: 'error', message: 'Could not save. Check your connection.' }))
      } else if (r.state) { skipSave.current = true; setS({ ...defaultState(), ...r.state }); setCloud({ state: 'ready', message: 'Loaded' }) }
      else {
        const seed = (readLocal(username) === null ? readLegacy() : null) ?? cur.current
        if (seed !== cur.current) { skipSave.current = true; setS(seed) }
        setCloud({ state: 'saving' })
        put('/api/planner/state', { state: seed }).then((x) => setCloud({ state: 'saved', lastSaved: x.savedAt })).catch(() => setCloud({ state: 'error', message: 'Could not save. Check your connection.' }))
      }
      setReady(true)
    }).catch((e) => { if (live) setLoadErr(e?.message || 'Could not load your data') })
    return () => { live = false }
  }, [attempt, username])

  const save = useCallback((state: PlannerState) => {
    setCloud((c) => ({ ...c, state: 'saving' })); saving.current = true
    return put('/api/planner/state', { state }).then((r) => {
      saving.current = false
      if (cur.current === state) { dirty.current = false; markDirty(username, false) }
      setCloud({ state: 'saved', lastSaved: r.savedAt || new Date().toISOString() })
    }).catch((e) => { saving.current = false; setCloud({ state: 'error', message: e?.message || 'Could not save. Check your connection.' }) })
  }, [username])

  // debounce 2s after every change
  useEffect(() => {
    if (skipSave.current) { skipSave.current = false; return }
    if (!loaded.current) return
    dirty.current = true; markDirty(username, true)
    const t = setTimeout(() => { save(s) }, 2000)
    return () => clearTimeout(t)
  }, [s, save, username])

  // poll every 45s (and when the tab becomes visible) so a second device stays in step, unless there are unsaved changes
  useEffect(() => {
    if (!ready) return
    let busy = false
    const pull = async () => {
      if (busy || document.visibilityState !== 'visible' || dirty.current || saving.current) return
      busy = true
      try {
        const r = await get('/api/planner/state')
        if (!r.state || dirty.current || saving.current) return
        const next = { ...defaultState(), ...r.state }
        if (stable(next) !== stable(cur.current)) { skipSave.current = true; setS(next); setCloud({ state: 'ready', message: 'Updated' }) }
      } catch { /* silent */ } finally { busy = false }
    }
    const iv = setInterval(pull, 45000)
    const vis = () => { if (document.visibilityState === 'visible') pull() }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', vis) }
  }, [ready])

  // flush unsaved work when the page is hidden/closed
  useEffect(() => {
    const flush = (e?: Event) => { if ((e?.type === 'pagehide' || document.visibilityState === 'hidden') && loaded.current && dirty.current) put('/api/planner/state', { state: cur.current }, { keepalive: true }).catch(() => undefined) }
    document.addEventListener('visibilitychange', flush); window.addEventListener('pagehide', flush)
    return () => { document.removeEventListener('visibilitychange', flush); window.removeEventListener('pagehide', flush) }
  }, [])

  const markStreak = (st: PlannerState): PlannerState => { const t = ymd(new Date()); return st.streakDates.includes(t) ? st : { ...st, streakDates: [...st.streakDates, t] } }

  const api = useMemo<Planner>(() => ({
    s, cloud,
    toggleDay(day) {
      let nowDone = false
      setS((p) => {
        const days = { ...p.days }; days[day] = !days[day]; nowDone = days[day]
        let n: PlannerState = { ...p, days }
        if (days[day]) { const all: Record<number, boolean> = {}; blocksFor(day).forEach((_, i) => (all[i] = true)); n.sess = { ...p.sess, [day]: all }; n = markStreak(n) }
        else { const sess = { ...p.sess }; delete sess[day]; n.sess = sess } // undo clears every ticked block too
        return n
      })
      return nowDone
    },
    toggleBlock(day, idx) {
      let dayDone = false
      setS((p) => {
        const row = { ...(p.sess[day] || {}) }; row[idx] = !row[idx]
        const total = blocksFor(day).length
        const done = Object.values(row).filter(Boolean).length >= total
        dayDone = done && !p.days[day]
        const n: PlannerState = { ...p, sess: { ...p.sess, [day]: row }, days: { ...p.days, [day]: done } }
        return row[idx] ? markStreak(n) : n
      })
      return { dayDone }
    },
    toggleWeekCheck: (key) => setS((p) => ({ ...p, wk: { ...p.wk, [key]: !p.wk[key] } })),
    toggleLesson: (i) => setS((p) => { const has = p.lessons.includes(i); const n = { ...p, lessons: has ? p.lessons.filter((x) => x !== i) : [...p.lessons, i] }; return has ? n : markStreak(n) }),
    toggleCheckpoint: (i) => setS((p) => ({ ...p, checkpoints: p.checkpoints.includes(i) ? p.checkpoints.filter((x) => x !== i) : [...p.checkpoints, i] })),
    addVocab: (v) => setS((p) => markStreak({ ...p, vocab: [{ ...v, d: ymd(new Date()) }, ...p.vocab] })),
    delVocab: (i) => setS((p) => ({ ...p, vocab: p.vocab.filter((_, k) => k !== i) })),
    addMock: (m, o) => setS((p) => ({ ...p, mocks: [...p.mocks, { ...m, o, d: ymd(new Date()) }] })),
    delMock: (i) => setS((p) => ({ ...p, mocks: p.mocks.filter((_, k) => k !== i) })),
    saveNote: (date, text) => setS((p) => ({ ...p, notes: { ...p.notes, [date]: text } })),
    update: (patch) => setS((p) => ({ ...p, ...patch })),
    addWriting: (r) => setS((p) => markStreak({ ...p, writing: [...(p.writing || []), { ...r, d: ymd(new Date()) }].slice(-200) })),
    addReading: (r) => setS((p) => markStreak({ ...p, readings: [...(p.readings || []), { ...r, d: ymd(new Date()) }].slice(-200) })),
    addListening: (r) => setS((p) => markStreak({ ...p, listenings: [...(p.listenings || []), { ...r, d: ymd(new Date()) }].slice(-200) })),
    exportJson() {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([JSON.stringify(cur.current, null, 2)], { type: 'application/json' }))
      a.download = 'ielts-allinone-progress.json'; document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    },
    importJson(text) { try { const j = JSON.parse(text); if (typeof j !== 'object' || !j) return false; setS({ ...defaultState(), ...j }); return true } catch { return false } },
    syncNow() { if (loaded.current) save(cur.current) },
  }), [s, cloud, save])

  if (!ready) {
    return (
      <div className="splash">
        {loadErr ? (
          <div className="splash-box">
            <p className="h3">Could not load your progress</p>
            <p className="muted">{loadErr}</p>
            <div className="row center gap"><button className="btn primary" onClick={() => setAttempt((a) => a + 1)}>Try again</button><button className="btn outline" onClick={() => logout()}>Log out</button></div>
          </div>
        ) : <div className="splash-box"><div className="spinner" /><p className="muted">Loading your progress...</p></div>}
      </div>
    )
  }
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
export function usePlanner() { const c = useContext(Ctx); if (!c) throw new Error('usePlanner outside PlannerProvider'); return c }
