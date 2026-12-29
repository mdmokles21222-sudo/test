import type { PlannerState } from './planner'
import { LESSONS, WEEKS } from './plan'

// Everything here is derived from the saved planner state: no new database fields, nothing to keep in sync.
export function streakFrom(dates: string[]): number {
  const t = [...new Set(dates)].sort()
  let n = 0
  const cur = new Date(); cur.setHours(12, 0, 0, 0)
  const f = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  if (!t.includes(f(cur))) cur.setDate(cur.getDate() - 1)
  for (const x of [...t].reverse()) {
    if (x === f(cur)) { n++; cur.setDate(cur.getDate() - 1) } else if (new Date(x + 'T12:00:00') < cur) break
  }
  return n
}
export function planStreak(days: Record<number, boolean>, upTo: number): number {
  let n = Math.min(150, Math.max(1, upTo)); if (!days[n]) n--
  let c = 0; while (n >= 1 && days[n]) { c++; n-- }
  return c
}

export type Stats = { xp: number; level: number; levelXp: number; nextXp: number; daysDone: number; blocksDone: number; streak: number; best: number }
export function computeStats(s: PlannerState, currentDay: number): Stats {
  const daysDone = Object.keys(s.days).filter((k) => s.days[+k]).length
  const blocksDone = Object.values(s.sess).reduce((n, row) => n + Object.values(row).filter(Boolean).length, 0)
  const xp = daysDone * 50 + blocksDone * 10 + s.lessons.length * 15 + s.vocab.length * 5 + s.mocks.length * 30 + s.checkpoints.length * 25 + Object.keys(s.wk).filter((k) => s.wk[k]).length * 5 +
    Object.values(s.notes).filter(Boolean).length * 5 + (s.writing?.length || 0) * 40 + (s.readings?.length || 0) * 25 + (s.listenings?.length || 0) * 25
  let level = 1, need = 100, left = xp
  while (left >= need) { left -= need; level++; need = 100 + (level - 1) * 40 }
  const streak = Math.max(planStreak(s.days, currentDay), streakFrom(s.streakDates))
  return { xp, level, levelXp: left, nextXp: need, daysDone, blocksDone, streak, best: streak }
}

export type Badge = { id: string; icon: string; title: string; hint: string; got: boolean }
export function badgesFor(s: PlannerState, st: Stats): Badge[] {
  const bestMock = s.mocks.reduce((m, x) => Math.max(m, x.o), 0)
  const bestWriting = (s.writing || []).reduce((m, x) => Math.max(m, x.overall), 0)
  return [
    { id: 'first', icon: '🌱', title: 'First step', hint: 'Finish your first study block', got: st.blocksDone >= 1 },
    { id: 'day1', icon: '✅', title: 'Day done', hint: 'Complete a full day', got: st.daysDone >= 1 },
    { id: 's3', icon: '🔥', title: '3-day streak', hint: 'Study 3 days in a row', got: st.streak >= 3 },
    { id: 's7', icon: '⚡', title: '7-day streak', hint: 'Study 7 days in a row', got: st.streak >= 7 },
    { id: 's30', icon: '🏆', title: '30-day streak', hint: 'Study 30 days in a row', got: st.streak >= 30 },
    { id: 'w1', icon: '📅', title: 'First week', hint: 'Complete 7 days', got: st.daysDone >= 7 },
    { id: 'v50', icon: '📚', title: '50 words', hint: 'Save 50 words in your notebook', got: s.vocab.length >= 50 },
    { id: 'l20', icon: '🎓', title: 'Lesson lover', hint: `Finish 20 of ${LESSONS.length} lessons`, got: s.lessons.length >= 20 },
    { id: 'wr', icon: '✍️', title: 'Writer', hint: 'Get your first writing analysed', got: (s.writing?.length || 0) >= 1 },
    { id: 'rd', icon: '📖', title: 'Reader', hint: 'Finish a reading exercise', got: (s.readings?.length || 0) >= 1 },
    { id: 'ls', icon: '🎧', title: 'Listener', hint: 'Finish a listening exercise', got: (s.listenings?.length || 0) >= 1 },
    { id: 'mock', icon: '📝', title: 'Mock taker', hint: 'Log a mock test', got: s.mocks.length >= 1 },
    { id: 'tgt', icon: '🎯', title: 'Target reached', hint: `Reach band ${s.target} in a mock or writing`, got: Math.max(bestMock, bestWriting) >= s.target },
    { id: 'ck', icon: '🧭', title: 'On track', hint: 'Tick 5 weekly checkpoints', got: Object.keys(s.wk).filter((k) => s.wk[k]).length >= 5 },
  ].map((b) => ({ ...b })) as Badge[] // WEEKS referenced to keep tree-shaking honest
}
export const WEEK_COUNT = WEEKS.length

const ENC = [
  'Every small step counts. Well done!', 'You showed up today. That is what matters.', 'Great focus! Your English is growing.', 'Nice work. Keep this rhythm.',
  'One more block done. You are getting stronger.', 'Brilliant! Slow and steady wins.',
]
export const cheer = () => ENC[Math.floor(Math.random() * ENC.length)]
