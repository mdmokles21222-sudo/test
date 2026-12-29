import weeksJson from '../data/weeks.json'
import planJson from '../data/plan.json'
import lessonsJson from '../data/lessons.json'
import wordsJson from '../data/words.json'
import sourcesJson from '../data/sources.json'
import resourcesJson from '../data/resources.json'
import appsJson from '../data/apps.json'
import decisionsJson from '../data/decisions.json'

export type Week = { t: string; g: string; gr: string; vo: string; sp: string; wr: string; ck: string[] }
export type Block = { k: string; min: number; fix?: number; task: string; src: string[] }
export type Phase = 'f' | 'b' | 'i'
export const WEEKS = weeksJson as Week[]
export const PLAN = planJson as Block[][]
export const LESSONS = lessonsJson as string[][] // [title, type, task, source, speaking]
export const WORDS = wordsJson as { w: string; bn: string }[]
export const SOURCES = sourcesJson as Record<string, { t: string; u: string }>
export const RESOURCES = resourcesJson as { n: string; u: string; tags: string[]; type: string; d: string }[]
export const APPS = appsJson as string[]
export const DECISIONS = decisionsJson as [string, string][]

export const PHASE_NAME: Record<Phase, string> = { f: 'Foundation', b: 'Bridge', i: 'IELTS' }
export const MONTHS = [
  { t: 'Month 1 - From Zero to Basic', w: [1, 4], ph: 'f' }, { t: 'Month 2 - Grammar + Communication', w: [5, 8], ph: 'f' },
  { t: 'Month 3 - Bridge to IELTS', w: [9, 12], ph: 'b' }, { t: 'Month 4 - IELTS module training', w: [13, 16], ph: 'i' },
  { t: 'Month 5 - Mock tests + Final', w: [17, 20], ph: 'i' },
] as { t: string; w: [number, number]; ph: Phase }[]
export const PHASE_DAYS: Record<Phase, [number, number]> = { f: [1, 56], b: [57, 84], i: [85, 150] }

export const weekOf = (day: number) => Math.min(20, Math.max(1, Math.ceil(day / 7)))
export const phaseOf = (week: number): Phase => (week <= 8 ? 'f' : week <= 12 ? 'b' : 'i')
export const clampDay = (d: number) => Math.max(1, Math.min(150, d))
export const blocksFor = (day: number): Block[] => PLAN[clampDay(day) - 1]
export const isReviewDay = (day: number) => (day - 1) % 7 === 6
/** minutes for a block after the student's daily-time setting (fixed blocks never scale) */
export const blockMinutes = (b: Block, mult: number) => (b.fix ? b.min : Math.max(5, Math.round((b.min * mult) / 5) * 5))

export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => ymd(new Date())
/** which plan day is "today" for a start date (can be < 1 or > 150) */
export function dayNumber(start: string): number {
  const s = new Date(start + 'T00:00:00'); const n = new Date(); n.setHours(0, 0, 0, 0)
  return Math.round((n.getTime() - s.getTime()) / 864e5) + 1
}
export function dateOfDay(start: string, day: number): Date { const d = new Date(start + 'T12:00:00'); d.setDate(d.getDate() + day - 1); return d }
export const fmtDate = (d: Date) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
export function daysUntil(date: string): number | null {
  if (!date) return null
  const n = new Date(); n.setHours(0, 0, 0, 0)
  return Math.ceil((new Date(date + 'T00:00:00').getTime() - n.getTime()) / 864e5)
}
/** IELTS rounding of an average: .25 -> .5, .75 -> next whole band */
export function bandRound(x: number): number { const f = Math.floor(x), r = x - f; return f + (r < 0.25 ? 0 : r < 0.75 ? 0.5 : 1) }
export const fmtClock = (secs: number) => `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')}`
