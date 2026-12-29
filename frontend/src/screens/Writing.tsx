import { TaskVisual, Visual } from '../ui/TaskVisual'
import { useEffect, useMemo, useRef, useState } from 'react'
import { post, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { usePlanner } from '../lib/planner'
import { cheer } from '../lib/game'
import { PageTitle } from '../ui/Shell'
import { SkillHero } from '../ui/SkillHero'
import { useTimer } from '../lib/useTimer'
import { fmtClock } from '../lib/plan'
import { Btn, Ring, Sheet, Skeleton, Celebrate, useCelebration } from '../ui/kit'
import { Icon } from '../ui/Icon'
import { ExamKeyboard, Edit } from '../ui/ExamKeyboard'
import { useScreenVisible } from '../lib/visible'
import { Highlighted, WErr } from '../ui/Highlighted'
import { success } from '../lib/haptics'

type Topic = { id?: string; title: string; dataDescription?: string; visual?: Visual | null; category?: string; minWords: number; task: 1 | 2; custom?: boolean }
type Crit = { label: string; score: number; note: string }
type Result = {
  task: 1 | 2; wordCount: number; minWords: number; belowMinimum: boolean; overall: number; lengthCapApplied?: boolean
  criteria: Record<string, Crit>; errors: WErr[]; strengths: string[]; weaknesses: string[]; improvements: string[]
  sentenceUpgrades: { original: string; better: string; why: string; usefulPhrases?: string[] }[]; improvedVersion: string; disclaimer?: string
}
type Draft = { task: 1 | 2; topic: Topic | null; text: string; exam: boolean }
const MIN_SEND = 30, MAX_SEND = 600, MAX_CHARS = 6000
const countWords = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0)
const RECENT = 'fluently_writing_recent'
const getRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) || '[]') } catch { return [] } }
const pushRecent = (t: string) => { try { localStorage.setItem(RECENT, JSON.stringify([t, ...getRecent().filter((x) => x !== t)].slice(0, 8))) } catch { /* ignore */ } }
const niceError = (e: unknown, fallback: string) => {
  if (e instanceof ApiError) {
    if (e.status === 429) return `Too many requests. Please wait ${e.retryAfter || 30} seconds and try again.`
    if (e.status === 502) return 'The checker is busy right now. Your writing is safe. Please try again in a moment.'
    return e.message
  }
  return fallback
}

export function Writing() {
  const { username } = useAuth(), visible = useScreenVisible()
  const KEY = `fluently_writing_draft:${username}`
  const loadDraft = (): Draft | null => { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); return d && typeof d.text === 'string' ? d : null } catch { return null } }
  const first = useMemo(loadDraft, [KEY])
  const [stage, setStage] = useState<'setup' | 'write' | 'result'>('setup')
  const [task, setTask] = useState<1 | 2>(first?.task || 2)
  const [topic, setTopic] = useState<Topic | null>(first?.topic || null)
  const [text, setText] = useState(first?.text || '')
  const [exam, setExam] = useState(!!first?.exam)
  const [result, setResult] = useState<Result | null>(null)
  const [snapshot, setSnapshot] = useState('') // the exact text that was sent, used for highlighting
  const [saved, setSaved] = useState(false)

  useEffect(() => { // autosave draft
    const t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify({ task, topic, text, exam } as Draft)); setSaved(true) } catch { /* storage full or blocked */ } }, 500)
    setSaved(false); return () => clearTimeout(t)
  }, [task, topic, text, exam, KEY])
  useEffect(() => { document.body.classList.toggle('exam-mode', exam && stage === 'write'); return () => document.body.classList.remove('exam-mode') }, [exam, stage])

  const clearAll = () => { try { localStorage.removeItem(KEY) } catch { /* ignore */ } setText(''); setTopic(null); setResult(null); setStage('setup') }
  if (stage === 'setup') return <Setup task={task} setTask={setTask} topic={topic} setTopic={setTopic} hasDraft={!!first?.text.trim() && !!first.topic} text={text} start={() => setStage('write')} />
  if (stage === 'write' && topic) return <Write task={task} topic={topic} text={text} setText={setText} exam={exam} setExam={setExam} saved={saved} back={() => setStage('setup')} done={(r, sent) => { setResult(r); setSnapshot(sent); setStage('result') }} />
  if (stage === 'result' && result) return <ResultView r={result} text={snapshot} back={() => setStage('write')} again={clearAll} />
  return <Setup task={task} setTask={setTask} topic={topic} setTopic={setTopic} hasDraft={false} text="" start={() => setStage('write')} />
}

function Setup({ task, setTask, topic, setTopic, hasDraft, text, start }: { task: 1 | 2; setTask: (t: 1 | 2) => void; topic: Topic | null; setTopic: (t: Topic | null) => void; hasDraft: boolean; text: string; start: () => void }) {
  const [kw, setKw] = useState('')
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  async function gen() {
    setBusy(true); setErr('')
    try {
      const j = await post('/api/generate-topic', { mode: 'writing', task, customPreference: kw.trim().slice(0, 80) || undefined, recent: getRecent() })
      const t: Topic = { id: j.id, title: j.title, dataDescription: j.dataDescription, visual: j.visual || null, category: j.category, minWords: j.minWords, task: j.task, custom: j.custom }
      pushRecent(t.title); setTopic(t)
    } catch (e) { setErr(niceError(e, 'Could not get a topic. Check your internet and try again.')) } finally { setBusy(false) }
  }
  return (
    <div className="stack screen-in">
      <SkillHero kind="writing" title="Writing" sub="Write, get kind feedback, and see how to say it better." chips={['Estimated band', 'Mistakes explained', 'Improved version']} />
      {hasDraft && topic && <div className="card soft row gap"><div className="grow"><b>You have a draft</b><div className="small muted">{text.trim().split(/\s+/).length} words saved on this phone</div></div><Btn kind="accent" size="sm" onClick={start}>Continue</Btn></div>}
      <div className="tasks">{([[1, 'chart', 'Task 1 · describe data', 'Explain a chart or table. 150 words or more.'], [2, 'pen', 'Task 2 · essay', 'Give your view with reasons. 250 words or more.']] as const).map(([n, ic, t, d]) => <button key={n} type="button" className={`pick tap ${task === n ? 'sel' : ''}`} aria-pressed={task === n} onClick={() => { setTask(n); setTopic(null) }}><span className="ico-box"><Icon n={ic} size={22} /></span><span><b>{t}</b><small>{d}</small></span></button>)}</div>
      <div className="card stack-s">
        <input className="input" value={kw} onChange={(e) => setKw(e.target.value)} maxLength={80} placeholder="Optional topic: type a subject you like (e.g. technology)" aria-label="Optional topic" onKeyDown={(e) => { if (e.key === 'Enter' && !busy) void gen() }} />
        <p className="tiny muted">{kw.trim() ? 'Your question will be about this topic.' : 'Leave it empty and tap Generate to get a topic for you.'}</p>
        <Btn onClick={gen} loading={busy} block>{topic ? 'Generate another topic' : 'Generate topic'}</Btn>
        {busy && <div className="stack-s"><Skeleton h={18} /><Skeleton h={18} w="80%" /></div>}
        {err && <div className="err" role="alert">{err}</div>}
      </div>
      {topic && <TopicCard topic={topic} />}
      {topic && <Btn kind="accent" size="lg" block onClick={start}><Icon n="pen" size={20} /> Start writing</Btn>}
    </div>
  )
}

function TopicCard({ topic }: { topic: Topic }) {
  return (
    <div className="card stack-s" style={{ borderColor: 'var(--accent)' }}>
      <div className="row gap-s wrap"><span className="tag">Task {topic.task}</span>{topic.category && <span className="tag">{topic.category}</span>}<span className="tag good">at least {topic.minWords} words</span></div>
      <p className="h3" style={{ lineHeight: 1.4 }}>{topic.title}</p>
      {topic.visual && <TaskVisual v={topic.visual} />}
      {topic.dataDescription && (topic.visual
        ? <details className="card soft small"><summary>Text version of the data</summary><p style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{topic.dataDescription}</p></details>
        : <div className="card soft small" style={{ whiteSpace: 'pre-wrap' }}>{topic.dataDescription}</div>)}
    </div>
  )
}

function Write({ task, topic, text, setText, exam, setExam, saved, back, done }: { task: 1 | 2; topic: Topic; text: string; setText: (t: string) => void; exam: boolean; setExam: (b: boolean) => void; saved: boolean; back: () => void; done: (r: Result, sent: string) => void }) {
  const visible = useScreenVisible()
  const ta = useRef<HTMLTextAreaElement>(null)
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''), [showTopic, setShowTopic] = useState(true), [info, setInfo] = useState(false)
  useEffect(() => { if (exam) requestAnimationFrame(() => ta.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })) }, [exam])
  const words = countWords(text), min = topic.minWords
  const clock = useTimer(`fluently_writing_clock:${task}`), limit = task === 1 ? 20 : 40
  useEffect(() => { setErr('') }, [text])
  const tooShort = words < MIN_SEND, tooLong = words > MAX_SEND
  const edit: Edit = (fn) => {
    const el = ta.current; if (!el) return
    const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a
    const r = fn(el.value, a, b); if (r.value.length > MAX_CHARS) return
    setText(r.value)
    requestAnimationFrame(() => { el.focus({ preventScroll: true }); el.setSelectionRange(r.caret, r.caret) })
  }
  const move = (d: -1 | 1) => { const el = ta.current; if (!el) return; const p = Math.max(0, Math.min(el.value.length, (d < 0 ? el.selectionStart : el.selectionEnd) + d)); el.focus({ preventScroll: true }); el.setSelectionRange(p, p) }
  async function submit() {
    setBusy(true); setErr('')
    try {
      const j = await post('/api/writing-eval', { task, topic: topic.title, dataDescription: topic.dataDescription, text })
      if (topic.id) void post('/api/bank/complete', { id: topic.id }).catch(() => {}) // finished: this topic will not come up again until the student has done them all
      done(j as Result, text)
    } catch (e) { setErr(niceError(e, 'Could not reach the checker. Check your internet. Your writing is saved.')) } finally { setBusy(false) }
  }
  const noAssist = { spellCheck: false, autoCorrect: 'off', autoCapitalize: 'off', autoComplete: 'off', 'data-gramm': 'false', 'data-gramm_editor': 'false', 'data-enable-grammarly': 'false' } as const
  const bar = Math.min(100, Math.round((words / min) * 100))
  return (
    <div className={`stack ${exam ? 'exam-pad' : ''} screen-in`}>
      <PageTitle title={`Task ${task}`} sub={saved ? 'Draft saved on this phone' : 'Saving...'} right={<button className="icon-btn" onClick={back} aria-label="Change topic"><Icon n="left" /></button>} />
      <div className="card flat"><button className="row between" style={{ width: '100%', background: 'none', border: 0, padding: 0, textAlign: 'left' }} onClick={() => setShowTopic((s) => !s)} aria-expanded={showTopic}><b className="small">Your topic</b><span className="small muted">{showTopic ? 'Hide' : 'Show'}</span></button>{showTopic && <div style={{ marginTop: 8 }}><TopicCard topic={topic} /></div>}</div>
      <div className="row between gap card flat wclock">
        <span className="small">{clock.running ? 'Time left' : clock.finished ? 'Time is up. Finish your sentence, then check.' : `In the exam you get about ${limit} minutes.`}</span>
        {clock.running || clock.finished ? <span className="row gap-s">{clock.running && <b role="timer">{fmtClock(clock.left)}</b>}<button type="button" className="chip" onClick={clock.stop}>Reset</button></span> : <button type="button" className="chip" onClick={() => clock.start(limit * 60)}>Start {limit} min timer</button>}
      </div>
      <div className="row between gap">
        <label className="row gap small bold" style={{ cursor: 'pointer' }}><input type="checkbox" checked={exam} onChange={(e) => { setExam(e.target.checked); if (e.target.checked) setShowTopic(false) }} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} /> Exam Mode (raw keyboard)</label>
        <button className="icon-btn" onClick={() => setInfo(true)} aria-label="What is Exam Mode?"><Icon n="info" size={20} /></button>
      </div>
      {exam && <div className="row between gap card flat" style={{ padding: '8px 12px' }}><div className="grow"><b className="small">{words} {words === 1 ? 'word' : 'words'}</b> <span className="tiny muted">/ {min}</span><div className="bar" style={{ marginTop: 4 }}><i style={{ width: `${bar}%`, background: words >= min ? 'var(--good)' : undefined }} /></div></div><Btn kind="accent" size="sm" loading={busy} disabled={tooShort || tooLong} onClick={submit}>Check</Btn></div>}
      {exam && err && <div className="err" role="alert">{err}</div>}
      <textarea
        ref={ta} className={`textarea write-ta ${exam ? 'exam-ta' : ''}`} value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
        placeholder="Start writing here..." aria-label="Your answer" inputMode={exam ? 'none' : 'text'} rows={exam ? 8 : 14} {...noAssist}
        onPaste={exam ? (e) => { e.preventDefault(); setErr('Paste is turned off in Exam Mode.') } : undefined}
        onDrop={exam ? (e) => e.preventDefault() : undefined} onDragOver={exam ? (e) => e.preventDefault() : undefined}
        onBeforeInput={exam ? (e) => { const t = (e.nativeEvent as InputEvent).inputType; if (t === 'insertFromPaste' || t === 'insertFromDrop' || t === 'insertFromYank') e.preventDefault() } : undefined}
        onContextMenu={exam ? (e) => e.preventDefault() : undefined}
      />
      {!exam && <div className="stack-s">
        <div className="row between small"><b>{words} {words === 1 ? 'word' : 'words'}</b><span className="muted">{words >= min ? 'You reached the target. Nice.' : `${min - words} more to reach ${min}`}</span></div>
        <div className="bar"><i style={{ width: `${bar}%`, background: words >= min ? 'var(--good)' : undefined }} /></div>
      </div>}
      {!exam && err && <div className="err" role="alert">{err}</div>}
      {tooLong && <div className="err">Please keep it under {MAX_SEND} words to check it.</div>}
      {!exam && <Btn kind="accent" size="lg" block loading={busy} disabled={tooShort || tooLong} onClick={submit}>{busy ? 'Reading your writing...' : 'Check my writing'}</Btn>}
      {tooShort && !exam && <p className="tiny muted center">Write at least {MIN_SEND} words to get feedback.</p>}
      {busy && <div className="stack-s"><Skeleton h={14} /><Skeleton h={14} w="85%" /><Skeleton h={14} w="60%" /><p className="tiny muted center">This can take up to a minute. Please keep this screen open.</p></div>}
      {exam && visible && <ExamKeyboard edit={edit} move={move} />}
      <Sheet open={info} onClose={() => setInfo(false)} title="About Exam Mode">
        <div className="stack-s small"><p>Exam Mode uses a keyboard built into the app, like a plain typing test: no suggestions, no auto-correct, no auto-capital letters, and paste is turned off. Tap in the text to move the cursor, or use the arrow keys. Hold ⌫ to delete quickly.</p>
          <p className="muted"><b>Honest note:</b> with Exam Mode off, we only ask your phone to reduce suggestions. Some phone keyboards ignore that, so we cannot fully switch them off. Exam Mode is the reliable way to practise without help.</p></div>
      </Sheet>
    </div>
  )
}

const LABELS: Record<string, string> = { task: 'Task response', coherence: 'Coherence', lexical: 'Vocabulary', grammar: 'Grammar' }
function ResultView({ r, text, back, again }: { r: Result; text: string; back: () => void; again: () => void }) {
  const p = usePlanner(), cel = useCelebration()
  const [step, setStep] = useState(0), [pick, setPick] = useState(-1)
  const saved = useRef(false)
  const prevRef = useRef<number | null>(null)
  useEffect(() => {
    if (saved.current) return; saved.current = true
    const hist = p.s.writing || []; prevRef.current = hist.length ? hist[hist.length - 1].overall : null
    p.addWriting({ task: r.task, overall: r.overall, words: r.wordCount }); success()
    const prev = prevRef.current
    if (prev === null) cel.fire('First writing checked!', 'That took courage. Every writer starts here.')
    else if (r.overall > prev) cel.fire(`You improved by ${(r.overall - prev).toFixed(1)}!`, `Last time ${prev.toFixed(1)}, now ${r.overall.toFixed(1)}. Keep going.`)
  }, [])
  const prev = prevRef.current
  const steps = ['Score', 'Mistakes', 'Improve']
  const errs = r.errors
  const e = pick >= 0 ? errs[pick] : null
  return (
    <div className="stack screen-in">
      <PageTitle title="Your result" sub={`${r.wordCount} words · Task ${r.task}`} />
      <div className="seg" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>{steps.map((s, i) => <button key={s} className={step === i ? 'on' : ''} onClick={() => setStep(i)}>{i + 1}. {s}</button>)}</div>
      {step === 0 && (
        <div className="stack">
          <div className="card center stack-s" style={{ background: 'linear-gradient(160deg,var(--primary),#2f6bff)', color: '#fff' }}>
            <div style={{ display: 'grid', placeItems: 'center' }}><Ring value={r.overall / 9} size={132} stroke={12} color="#ffb36b"><div><div style={{ fontSize: '2.4rem', fontWeight: 800, lineHeight: 1 }}>{r.overall.toFixed(1)}</div><div className="tiny" style={{ opacity: .85 }}>estimated band</div></div></Ring></div>
            <p className="small" style={{ opacity: .95 }}>{prev === null ? 'A great start. Now you have a number to beat.' : r.overall > prev ? `Up from ${prev.toFixed(1)}. You are improving.` : r.overall === prev ? 'Steady. Fix the mistakes below to move up.' : cheer()}</p>
          </div>
          {r.lengthCapApplied && <div className="card" style={{ background: 'var(--warn-soft)' }}><b className="small">Why is the score limited?</b><p className="small">Your answer is shorter than the minimum ({r.minWords} words), so the score is capped. Writing the full length is the quickest way to go up.</p></div>}
          <div className="card stack-s">{Object.entries(r.criteria).map(([k, c]) => (
            <details key={k}><summary className="row between" style={{ cursor: 'pointer', listStyle: 'none' }}><span className="small bold">{LABELS[k] || c.label}</span><span className="bold">{c.score.toFixed(1)}</span></summary><div className="bar" style={{ margin: '6px 0' }}><i style={{ width: `${(c.score / 9) * 100}%` }} /></div><p className="small muted">{c.note}</p></details>))}</div>
          {!!r.strengths.length && <div className="card" style={{ background: 'var(--good-soft)' }}><b>What you did well</b><ul className="small" style={{ paddingLeft: 18, marginTop: 6 }}>{r.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
          {!!r.improvements.length && <div className="card"><b>Next steps</b><ul className="small" style={{ paddingLeft: 18, marginTop: 6 }}>{r.improvements.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
          {r.disclaimer && <p className="tiny muted center">{r.disclaimer}</p>}
        </div>
      )}
      {step === 1 && (
        <div className="stack">
          {errs.length === 0 ? <div className="card center"><div style={{ fontSize: '2rem' }}>🌟</div><b>No clear mistakes found</b><p className="small muted">Lovely. Try the next step to make your writing even stronger.</p></div> : (
            <>
              <p className="small muted">Tap an underlined part to see the fix. Mistakes are how we learn.</p>
              <div className="card"><Highlighted text={text} errors={errs} onPick={setPick} active={pick} /></div>
              <div className="stack-s">{errs.map((x, i) => (
                <details key={i} className="acc" open={pick === i}><summary><span className="grow"><span className={`dot ${x.severity === 'mistake' ? 'bad' : 'soft'}`} /> <s className="muted">{x.original}</s> → <b>{x.corrected}</b></span><span className="tag">{x.type}</span></summary>
                  <div className="acc-body small">{x.explanation}{!x.matched && <div className="tiny muted" style={{ marginTop: 4 }}>(We could not underline this one in your text.)</div>}</div></details>))}</div>
            </>
          )}
        </div>
      )}
      {step === 2 && (
        <div className="stack">
          {!!r.sentenceUpgrades.length && <div className="stack-s"><h2 className="h2">Sentence upgrades</h2>{r.sentenceUpgrades.map((u, i) => (
            <div key={i} className="card stack-s"><p className="small muted">{u.original}</p><p><b>{u.better}</b></p><p className="small">{u.why}</p>{!!u.usefulPhrases?.length && <div className="row wrap gap-s">{u.usefulPhrases.map((x) => <span key={x} className="tag">{x}</span>)}</div>}</div>))}</div>}
          <h2 className="h2">Your Improved Writing Example</h2>
          <div className="cols2"><div className="card"><div className="tiny muted bold">YOUR WRITING</div><p className="small" style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{text}</p></div>
            <div className="card" style={{ borderColor: 'var(--good)' }}><div className="tiny bold" style={{ color: 'var(--good)' }}>IMPROVED EXAMPLE</div><p className="small" style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{r.improvedVersion}</p></div></div>
          <p className="tiny muted">This is one possible improved version, not the only correct answer. Learn the phrases, then write your own.</p>
        </div>
      )}
      <div className="grid2">{step > 0 ? <Btn kind="outline" onClick={() => setStep(step - 1)}>Back</Btn> : <Btn kind="outline" onClick={back}>Edit my writing</Btn>}{step < 2 ? <Btn onClick={() => { setStep(step + 1); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Next</Btn> : <Btn kind="accent" onClick={again}>Write something new</Btn>}</div>
      <Sheet open={!!e} onClose={() => setPick(-1)} title="Let's fix this">
        {e && <div className="stack-s"><div className="card" style={{ background: 'var(--bad-soft)' }}><div className="tiny bold">YOU WROTE</div><p>{e.original}</p></div><div className="card" style={{ background: 'var(--good-soft)' }}><div className="tiny bold">BETTER</div><p><b>{e.corrected}</b></p></div><p className="small"><span className="tag">{e.type}</span> {e.explanation}</p>{e.severity === 'less_natural' && <p className="tiny muted">This is not wrong, just less natural.</p>}</div>}
      </Sheet>
      <Celebrate show={!!cel.c} title={cel.c?.title || ''} text={cel.c?.text || ''} onClose={cel.clear} />
    </div>
  )
}
