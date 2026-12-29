import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { post, ApiError } from '../lib/api'
import { usePlanner } from '../lib/planner'
import { PageTitle } from '../ui/Shell'
import { SkillHero } from '../ui/SkillHero'
import { Btn, Ring, Skeleton, Celebrate, useCelebration } from '../ui/kit'
import { Icon } from '../ui/Icon'
import { WordSheet } from '../ui/WordSheet'
import { TapText, cleanWord } from '../ui/TapText'
import { useSwipe } from '../lib/swipe'
import { tick, success } from '../lib/haptics'
import { fmtClock } from '../lib/plan'
import { useScreenVisible } from '../lib/visible'

type Q = { question: string; options: string[]; answerIndex: number; explanation: string }
type Passage = { id: string; title: string; topic: string; passage: string; wordCount: number; questions: Q[]; glossary: { word: string; meaning: string }[] }
// Reading pace constants (words per minute). They set the speed of the highlighter only.
const SPEEDS = { fast: { wpm: 300, label: 'Fast', hint: 'Skimming practice' }, normal: { wpm: 180, label: 'Normal', hint: 'Comfortable reading' }, slow: { wpm: 100, label: 'Slow', hint: 'Careful, word by word' } } as const
type Speed = keyof typeof SPEEDS
const RECENT = 'fluently_reading_recent'
const recent = (): { titles: string[]; topics: string[] } => { try { return JSON.parse(localStorage.getItem(RECENT) || '') } catch { return { titles: [], topics: [] } } }
const remember = (t: string, tp: string) => { try { const r = recent(); localStorage.setItem(RECENT, JSON.stringify({ titles: [t, ...r.titles].slice(0, 8), topics: [tp, ...r.topics].slice(0, 8) })) } catch { /* ignore */ } }
const niceError = (e: unknown) => e instanceof ApiError ? (e.status === 429 ? `Please wait ${e.retryAfter || 30} seconds and try again.` : e.status === 502 ? 'Could not make a passage right now. Please try again.' : e.message) : 'Could not reach the server. Check your internet.'

const Word = memo(function Word({ i, t, s }: { i: number; t: string; s: 'past' | 'cur' | 'next' }) {
  return <><span id={`rw${i}`} data-i={i} className={`rw ${s}`}>{t}</span>{' '}</>
})

export function Reading() {
  const p = usePlanner(), cel = useCelebration()
  const [stage, setStage] = useState<'setup' | 'read' | 'finish' | 'quiz' | 'done'>('setup')
  const [speed, setSpeed] = useState<Speed>('normal')
  const [data, setData] = useState<Passage | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [activeMs, setActiveMs] = useState(0), [score, setScore] = useState(0)

  async function generate() {
    setBusy(true); setErr('')
    try {
      const r = recent()
      const j = await post('/api/reading-generate', { recentTitles: r.titles, recentTopics: r.topics })
      remember(j.title, j.topic); setData(j as Passage); setStage('read')
    } catch (e) { setErr(niceError(e)) } finally { setBusy(false) }
  }
  if (stage === 'setup' || !data) return (
    <div className="stack screen-in">
      <SkillHero kind="reading" title="Reading" sub="Follow the highlighter, then answer a few questions." chips={p.s.readings?.length ? [`${p.s.readings.length} finished`] : ['Your first passage is waiting']} />
      <div className="stack-s"><h2 className="h2">Choose your pace</h2>
        <div className="grid3 pace-list" style={{ gridTemplateColumns: '1fr' }}>{(Object.keys(SPEEDS) as Speed[]).map((k, n) => <button key={k} className={`pick tap plan ${speed === k ? 'sel' : ''}`} aria-pressed={speed === k} onClick={() => { tick(); setSpeed(k) }}><span className="meter" aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} className={i < [4, 3, 2][n] ? 'on' : ''} />)}</span><span className="grow"><b>{SPEEDS[k].label}</b><small>{SPEEDS[k].hint}</small></span><span className="tag">{SPEEDS[k].wpm} wpm</span></button>)}</div></div>
      <div className="card stack-s">
        <Btn kind="accent" size="lg" block loading={busy} onClick={generate}><Icon n="book" size={20} /> {busy ? 'Writing your passage...' : 'Get a passage'}</Btn>
        {busy && <div className="stack-s"><Skeleton h={14} /><Skeleton h={14} w="90%" /><Skeleton h={14} w="70%" /></div>}
        {err && <div className="err" role="alert">{err}</div>}
      </div>
      <p className="tiny muted center">The highlighter moves at a steady pace to guide your eyes. It does not measure how well you read or pronounce words.</p>
    </div>
  )
  if (stage === 'read') return <Reader d={data} speed={speed} setSpeed={setSpeed} onFinish={(ms) => { setActiveMs(ms); success(); setStage('finish') }} onExit={() => setStage('setup')} />
  if (stage === 'finish') {
    const mins = Math.max(activeMs, 1000) / 60000
    return (
      <div className="stack screen-in center">
        <PageTitle title="Finished reading" sub={data.title} />
        <div className="card stack-s"><div className="grid2"><div><div className="h1">{fmtClock(Math.round(activeMs / 1000))}</div><div className="small muted">reading time</div></div><div><div className="h1">{Math.round(data.wordCount / mins)}</div><div className="small muted">words per minute</div></div></div>
          <p className="tiny muted">This is the pace you practised at ({SPEEDS[speed].label}). It is a guide, not a score.</p></div>
        <Btn kind="accent" size="lg" block onClick={() => setStage('quiz')}>Answer {data.questions.length} questions</Btn>
        <Btn kind="ghost" onClick={() => setStage('read')}>Read it again</Btn>
      </div>
    )
  }
  if (stage === 'quiz') return <Quiz d={data} onDone={(sc) => { setScore(sc); void post('/api/bank/complete', { id: data.id }).catch(() => {}); p.addReading({ wpm: SPEEDS[speed].wpm, score: sc, total: data.questions.length }); if (sc === data.questions.length) cel.fire('Perfect score!', 'Every answer right. Brilliant reading.'); setStage('done') }} />
  return <Done d={data} score={score} again={() => { setData(null); setStage('setup') }} cel={cel} />
}

function Reader({ d, speed, setSpeed, onFinish, onExit }: { d: Passage; speed: Speed; setSpeed: (s: Speed) => void; onFinish: (activeMs: number) => void; onExit: () => void }) {
  const paras = useMemo(() => d.passage.split(/\n+/).map((x) => x.trim()).filter(Boolean), [d])
  const toks = useMemo(() => { let n = 0; return paras.map((para) => para.split(/\s+/).map((t) => ({ t, i: n++ }))) }, [paras])
  const flat = useMemo(() => toks.flat(), [toks])
  const n = flat.length
  const starts = useMemo(() => flat.filter((w, k) => k === 0 || /[.!?]["')\]]*$/.test(flat[k - 1].t)).map((w) => w.i), [flat])
  const [idx, setIdx] = useState(0), [playing, setPlaying] = useState(false), [mode, setMode] = useState<'jump' | 'meaning'>('jump'), [word, setWord] = useState<string | null>(null)
  const base = useRef(0), t0 = useRef(0), idxRef = useRef(0), done = useRef(false)
  const wpm = SPEEDS[speed].wpm
  const activeMs = () => base.current + (playing ? performance.now() - t0.current : 0)
  const seek = useCallback((to: number, w = wpm) => { const i = Math.max(0, Math.min(n - 1, to)); base.current = (i * 60000) / w + 1; t0.current = performance.now(); idxRef.current = i; setIdx(i) }, [n, wpm])

  useEffect(() => {
    if (!playing) return
    let raf = 0
    const loop = () => {
      const i = Math.floor(((base.current + performance.now() - t0.current) / 60000) * wpm)
      if (i >= n) { if (!done.current) { done.current = true; setPlaying(false); onFinish(base.current + performance.now() - t0.current) } return }
      if (i !== idxRef.current) {
        idxRef.current = i; setIdx(i)
        const el = document.getElementById(`rw${i}`), r = el?.getBoundingClientRect()
        if (r && (r.top < 150 || r.bottom > window.innerHeight - 230)) el!.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [playing, wpm, n, onFinish])

  const toggle = () => { tick(); if (playing) { base.current += performance.now() - t0.current; setPlaying(false) } else { t0.current = performance.now(); setPlaying(true) } }
  const pauseNow = () => { if (playing) { base.current += performance.now() - t0.current; setPlaying(false) } }
  const visible = useScreenVisible()
  useEffect(() => { if (!visible) pauseNow() }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps
  const setSp = (s: Speed) => { tick(); setSpeed(s); base.current = (idxRef.current * 60000) / SPEEDS[s].wpm + 1; t0.current = performance.now() }
  const next = () => { tick(); const s = starts.find((x) => x > idxRef.current); seek(s ?? n - 1) }
  const prev = () => { tick(); const s = [...starts].reverse().find((x) => x < idxRef.current - 1); seek(s ?? 0) }
  const restart = () => { tick(); done.current = false; seek(0); setPlaying(false); base.current = 0; window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const tap = (i: number) => { if (mode === 'meaning') { pauseNow(); setWord(cleanWord(flat[i].t)) } else { tick(); seek(i) } }
  const swipe = useSwipe(next, prev)
  const pct = Math.round((idx / Math.max(1, n - 1)) * 100)

  return (
    <div className="stack screen-in">
      <PageTitle title={d.title} sub={`${d.wordCount} words · ${SPEEDS[speed].label} ${wpm} wpm`} right={<button className="icon-btn" onClick={onExit} aria-label="Close"><Icon n="x" /></button>} />
      <div className="seg"><button className={mode === 'jump' ? 'on' : ''} onClick={() => setMode('jump')}>Tap word: jump</button><button className={mode === 'meaning' ? 'on' : ''} onClick={() => setMode('meaning')}>Tap word: meaning</button></div>
      <div className="card reader" {...swipe} aria-label="Passage">
        {toks.map((para, pi) => <p key={pi} className="rd-p">{para.map(({ t, i }) => <span key={i} onClick={() => tap(i)} role="button" tabIndex={-1}><Word i={i} t={t} s={i < idx ? 'past' : i === idx ? 'cur' : 'next'} /></span>)}</p>)}
      </div>
      <div className="dock card">
        <div className="bar" style={{ marginBottom: 8 }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pct}%` }} /></div>
        <div className="row between gap">
          <button className="icon-btn" onClick={restart} aria-label="Restart"><Icon n="refresh" /></button>
          <button className="icon-btn" onClick={prev} aria-label="Previous sentence"><Icon n="left" /></button>
          <button className="play" onClick={toggle} aria-label={playing ? 'Pause' : idx > 0 ? 'Resume' : 'Start'}><Icon n={playing ? 'pause' : 'play'} size={28} /></button>
          <button className="icon-btn" onClick={next} aria-label="Next sentence"><Icon n="right" /></button>
          <div className="speedpick">{(Object.keys(SPEEDS) as Speed[]).map((k) => <button key={k} className={speed === k ? 'on' : ''} onClick={() => setSp(k)} aria-label={`${SPEEDS[k].label} speed`}>{SPEEDS[k].label[0]}</button>)}</div>
        </div>
      </div>
      <WordSheet word={word} onClose={() => setWord(null)} />
    </div>
  )
}

function Quiz({ d, onDone }: { d: Passage; onDone: (score: number) => void }) {
  const [qi, setQi] = useState(0), [ans, setAns] = useState<(number | null)[]>(() => d.questions.map(() => null))
  const q = d.questions[qi], a = ans[qi], last = qi === d.questions.length - 1
  const choose = (k: number) => { if (a !== null) return; tick(); if (k === q.answerIndex) success(); setAns((x) => x.map((v, i) => (i === qi ? k : v))) }
  const swipe = useSwipe(() => a !== null && !last && setQi(qi + 1), () => qi > 0 && setQi(qi - 1))
  const score = ans.filter((v, i) => v === d.questions[i].answerIndex).length
  return (
    <div className="stack screen-in" {...swipe}>
      <PageTitle title="Questions" sub={`${qi + 1} of ${d.questions.length}`} />
      <div className="bar"><i style={{ width: `${((qi + (a !== null ? 1 : 0)) / d.questions.length) * 100}%` }} /></div>
      <div className="card stack-s"><p className="h3" style={{ lineHeight: 1.4 }}>{q.question}</p>
        {q.options.map((o, k) => { const st = a === null ? '' : k === q.answerIndex ? 'right' : k === a ? 'wrong' : 'dim'; return <button key={k} className={`opt ${st}`} onClick={() => choose(k)} aria-pressed={a === k}><span className="optk">{'ABCD'[k]}</span><span className="grow">{o}</span>{st === 'right' && <Icon n="check" size={20} stroke={3} />}{st === 'wrong' && <Icon n="x" size={20} stroke={3} />}</button> })}
        {a !== null && <div className={`card flat ${a === q.answerIndex ? 'okc' : 'badc'}`} role="status"><b>{a === q.answerIndex ? 'Correct! 🎉' : 'Not quite. That is okay.'}</b><p className="small" style={{ marginTop: 4 }}>{q.explanation}</p></div>}
      </div>
      <div className="grid2"><Btn kind="outline" disabled={qi === 0} onClick={() => setQi(qi - 1)}>Back</Btn><Btn kind="accent" disabled={a === null} onClick={() => (last ? onDone(score) : setQi(qi + 1))}>{last ? 'See my result' : 'Next'}</Btn></div>
      <p className="tiny muted center">Tip: swipe left and right to move between questions.</p>
    </div>
  )
}

function Done({ d, score, again, cel }: { d: Passage; score: number; again: () => void; cel: ReturnType<typeof useCelebration> }) {
  const [word, setWord] = useState<string | null>(null), [sent, setSent] = useState(''), [open, setOpen] = useState(false)
  const total = d.questions.length
  return (
    <div className="stack screen-in">
      <PageTitle title="Well done" sub={d.title} />
      <div className="card center stack-s"><div style={{ display: 'grid', placeItems: 'center' }}><Ring value={score / total} size={120} stroke={11} color="var(--good)"><div className="h1">{score}/{total}</div></Ring></div><p className="small muted">{score === total ? 'Perfect. Try a harder topic next.' : score >= total / 2 ? 'Good work. Check the ones you missed in the passage.' : 'Reading gets easier every time. Try the Slow pace next.'}</p></div>
      {!!d.glossary.length && <div className="card stack-s"><h2 className="h2">Useful words</h2>{d.glossary.map((g) => <div key={g.word} className="small"><b>{g.word}</b> <span className="muted">{g.meaning}</span></div>)}</div>}
      <div className="card"><button className="row between" style={{ width: '100%', background: 'none', border: 0, padding: 0 }} onClick={() => setOpen((o) => !o)} aria-expanded={open}><b>Read the passage again</b><span className="small muted">{open ? 'Hide' : 'Show'}</span></button>{open && <div className="stack-s" style={{ marginTop: 8 }}><p className="tiny muted">Tap any word to see what it means.</p><div className="reader-txt"><TapText text={d.passage} onWord={(w, s) => { setWord(w); setSent(s) }} /></div></div>}</div>
      <Btn kind="accent" size="lg" block onClick={again}>Read another</Btn>
      <WordSheet word={word} sentence={sent} onClose={() => setWord(null)} />
      <Celebrate show={!!cel.c} title={cel.c?.title || ''} text={cel.c?.text || ''} onClose={cel.clear} />
    </div>
  )
}
