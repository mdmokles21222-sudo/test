import { useEffect, useState } from 'react'
import { get, post, ApiError } from '../lib/api'
import { useRouter } from '../lib/router'
import { useAttempt, deadlineFor, fmtClock, WritingRes } from '../lib/mockAttempt'
import { PageTitle } from '../ui/Shell'
import { Btn, Skeleton } from '../ui/kit'
import { ExamKeyboard, Edit } from '../ui/ExamKeyboard'
import { useScreenVisible } from '../lib/visible'
import { useRef } from 'react'
import { TaskVisual, Visual } from '../ui/TaskVisual'

type Task = { title: string; dataDescription: string; minWords: number; visual?: Visual | null }
const MINUTES = 60, MIN_TO_CHECK = 30
const count = (s: string) => (s.match(/[A-Za-z0-9À-ɏ]+(?:['’\-][A-Za-z0-9À-ɏ]+)*/g) || []).length
const niceError = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')

export function MockWriting() {
  const { go } = useRouter(), { a, update } = useAttempt()
  const [w, setW] = useState<{ task1: Task; task2: Task } | null>(null), [err, setErr] = useState(''), [step, setStep] = useState('')
  const [tab, setTab] = useState<1 | 2>(1), [t1, setT1] = useState(a?.draftW?.t1 || ''), [t2, setT2] = useState(a?.draftW?.t2 || '')
  const [left, setLeft] = useState(MINUTES * 60)
  useEffect(() => { if (!a) go('/mock', true) }, [a, go])
  const [kb, setKb] = useState(true), visible = useScreenVisible(), ta = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { document.body.classList.toggle('exam-mode', kb && visible && !!w); return () => document.body.classList.remove('exam-mode') }, [kb, visible, w])
  const edit: Edit = (fn) => {
    const el = ta.current; if (!el) return
    const r = fn(el.value, el.selectionStart, el.selectionEnd); if (r.value.length > 12000) return
    ;(tab === 1 ? setT1 : setT2)(r.value)
    requestAnimationFrame(() => { el.focus({ preventScroll: true }); el.setSelectionRange(r.caret, r.caret) })
  }
  const move = (d: -1 | 1) => { const el = ta.current; if (!el) return; const p = Math.max(0, Math.min(el.value.length, (d < 0 ? el.selectionStart : el.selectionEnd) + d)); el.focus({ preventScroll: true }); el.setSelectionRange(p, p) }
  useEffect(() => { if (a) get(`/api/mock/${a.mockId}`).then((j) => setW(j.mock.writing)).catch((e) => setErr(niceError(e))) }, [a?.mockId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (a && (t1 || t2)) update({ draftW: { t1, t2 } }) }, [t1, t2]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!a || !w) return
    const dl = deadlineFor(a, 'writing', MINUTES), tick = () => setLeft(Math.max(0, Math.round((dl - Date.now()) / 1000)))
    tick(); const t = setInterval(tick, 1000); return () => clearInterval(t)
  }, [a?.mockId, !!w]) // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    if (!a || !w || step) return
    setErr('')
    if (count(t1) < MIN_TO_CHECK || count(t2) < MIN_TO_CHECK) { setErr(`Write at least ${MIN_TO_CHECK} words in both tasks so they can be checked. A task left empty cannot be given an honest band.`); return }
    try {
      const out: any[] = []
      for (const [n, text, task] of [[1, t1, w.task1], [2, t2, w.task2]] as [1 | 2, string, Task][]) {
        setStep(`Checking Task ${n}...`)
        out.push(await post('/api/writing-eval', { task: n, topic: task.title, dataDescription: task.dataDescription, text }))
      }
      setStep('Working out your Writing band...')
      const wb = await post('/api/mock/writing-band', { task1: out[0].overall, task2: out[1].overall })
      const info = (r: any): WritingRes['t1'] => ({ band: r.overall, wordCount: r.wordCount, improvements: (r.improvements || []).slice(0, 3), capped: !!r.lengthCapApplied })
      update({ W: { band: wb.band, t1: info(out[0]), t2: info(out[1]) }, draftW: undefined }); go('/mock', true)
    } catch (e) { setErr(niceError(e)) } finally { setStep('') }
  }
  if (!a) return null
  if (!w) return <div className="stack"><PageTitle title="Writing" back="/mock" />{err ? <div className="err" role="alert">{err}</div> : <><Skeleton h={60} /><Skeleton h={200} /></>}</div>
  const task = tab === 1 ? w.task1 : w.task2, text = tab === 1 ? t1 : t2, n = count(text)
  return (
    <div className="stack screen-in">
      <PageTitle title="Writing" sub="Task 1 about 20 minutes, Task 2 about 40 minutes (Task 2 counts double)." back="/mock" />
      <div className={`tmr ${left < 300 ? 'low' : ''}`} role="timer"><span>Time left</span><span>{fmtClock(left)}</span></div>
      <div className="seg"><button className={tab === 1 ? 'on' : ''} onClick={() => setTab(1)}>Task 1 ({count(t1)})</button><button className={tab === 2 ? 'on' : ''} onClick={() => setTab(2)}>Task 2 ({count(t2)})</button></div>
      <div className="card stack-s"><b>{task.title}</b>{task.visual && <TaskVisual v={task.visual} />}{task.dataDescription && !task.visual && <p className="small"><span className="muted">What the visual shows: </span>{task.dataDescription}</p>}<p className="small muted">Write at least {task.minWords} words.</p></div>
      <textarea ref={ta} style={kb ? { scrollMarginTop: 70 } : undefined} onFocus={(e) => { if (kb) e.target.scrollIntoView({ block: 'start' }) }} inputMode={kb ? 'none' : 'text'} onPaste={kb ? (e) => e.preventDefault() : undefined} className="input" rows={kb ? 8 : 14} value={text} onChange={(e) => (tab === 1 ? setT1 : setT2)(e.target.value)} placeholder="Start writing here..." aria-label={`Task ${tab} answer`} spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off" />
      <p className={`small ${n >= task.minWords ? '' : 'muted'}`} aria-live="polite"><b>{n}</b> words {n >= task.minWords ? '(minimum reached)' : `(${task.minWords - n} more to reach the minimum)`}</p>
      {err && <div className="err" role="alert">{err}</div>}
      <Btn kind="accent" size="lg" block loading={!!step} onClick={submit}>{step || 'Submit Writing and get my band'}</Btn>
      <button type="button" className="chip" onClick={() => setKb(!kb)}>Virtual keyboard: {kb ? 'On' : 'Off'}</button>
      {kb && visible && <><div style={{ height: 260 }} /><ExamKeyboard edit={edit} move={move} /></>}
      <p className="tiny muted center">Spell-check is off, like the real exam. Your drafts are saved on this device.</p>
    </div>
  )
}
