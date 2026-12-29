import { useCallback, useState } from 'react'

const KEY = 'fluently_mock_attempt_v1'
export type Review = { part: number; index: number; question: string; options: string[]; yourAnswer: number; correctIndex: number; correct: boolean; explanation: string }
export type ObjRes = { band: number; raw: number; total: number; perPart: { part: number; raw: number; total: number }[]; review: Review[]; transcripts?: { part: number; title: string; lines: { speaker: string; text: string }[] }[] }
export type WritingRes = { band: number; t1: { band: number; wordCount: number; improvements: string[]; capped: boolean }; t2: { band: number; wordCount: number; improvements: string[]; capped: boolean } }
export type SpeakingRes = { band: number; criteria: Record<string, { label: string; score: number; note: string; estimated?: boolean }>; strengths: string[]; improvements: string[]; wordCount: number; capApplied: boolean }
export type Attempt = {
  mockId: string; title: string; started: number
  timers?: Record<string, number>
  draftL?: { ans: number[]; part: number; played: boolean[] }
  draftR?: { ans: number[]; tab: number }
  draftW?: { t1: string; t2: string }
  L?: ObjRes; R?: ObjRes; W?: WritingRes; S?: SpeakingRes
  overall?: number; saved?: boolean
}

export function loadAttempt(): Attempt | null {
  try { const a = JSON.parse(localStorage.getItem(KEY) || 'null'); return a && typeof a.mockId === 'string' ? a : null } catch { return null }
}
function persist(a: Attempt | null) { try { if (a) localStorage.setItem(KEY, JSON.stringify(a)); else localStorage.removeItem(KEY) } catch { /* private mode: still works until reload */ } }

export function useAttempt() {
  const [a, setA] = useState<Attempt | null>(loadAttempt)
  const update = useCallback((patch: Partial<Attempt>) => {
    const cur = loadAttempt()
    if (!cur) return null
    const next = { ...cur, ...patch }
    persist(next); setA(next); return next
  }, [])
  const begin = useCallback((mockId: string, title: string) => { const n: Attempt = { mockId, title, started: Date.now() }; persist(n); setA(n); return n }, [])
  const clear = useCallback(() => { persist(null); setA(null) }, [])
  return { a, update, begin, clear }
}

/** Seconds left for a timed section. The deadline is stored, so reloading the page does not give extra time. */
export function deadlineFor(a: Attempt, section: string, minutes: number): number {
  const t = a.timers?.[section]
  if (t) return t
  const d = Date.now() + minutes * 60000
  const cur = loadAttempt()
  if (cur) persist({ ...cur, timers: { ...(cur.timers || {}), [section]: d } })
  return d
}
export const fmtClock = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`
