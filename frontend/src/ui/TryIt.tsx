import { useEffect, useState } from 'react'
import { Link } from '../lib/router'
import { MONTHS, WORDS } from '../lib/plan'
import { Icon } from './Icon'
import { fmtClock } from '../lib/plan'

// Small tools a visitor can use without an account. Everything runs in the browser and nothing is saved or sent.

const QUIZ: [string, string[], number, string][] = [
  ['She ___ to college every day.', ['go', 'goes', 'going'], 1, 'With he, she or it, add -s or -es.'],
  ['I ___ English now.', ['am studying', 'study', 'studies'], 0, '"Now" takes am, is or are with -ing.'],
  ['They ___ a film last night.', ['watch', 'have watch', 'watched'], 2, 'A finished time takes the past form.'],
  ['I have lived here ___ 2020.', ['for', 'since', 'from'], 1, '"Since" goes with a starting point.'],
  ['If it rains, we ___ at home.', ['will stay', 'stayed', 'would stayed'], 0, 'A real possibility: present after "if", then "will".'],
  ['The number of students ___ sharply.', ['have risen', 'rising', 'has risen'], 2, '"The number of" is singular.'],
]

function LevelCheck({ join }: { join: string }) {
  const [answers, setAnswers] = useState<number[]>([])
  const i = answers.length
  if (i === QUIZ.length) {
    const right = answers.filter((a, k) => a === QUIZ[k][2]).length
    const m = MONTHS[right <= 2 ? 0 : right <= 4 ? 1 : 2]
    return (
      <div className="stack-s">
        <p className="try-score"><b>{right}</b> of {QUIZ.length} right</p>
        <p>Pay most attention from <b>{m.t}</b>. The plan starts at day one, so earlier days work as quick revision.</p>
        <p className="tiny muted">This is a six-question grammar check, not an IELTS band.</p>
        <details><summary className="small bold">See the answers</summary>{QUIZ.map(([q, o, a, why]) => <p key={q} className="small"><b>{q.replace('___', o[a])}</b><br /><span className="muted">{why}</span></p>)}</details>
        <div className="row wrap gap-s"><Link to={join} className="btn accent">Start the plan</Link><button type="button" className="btn outline" onClick={() => setAnswers([])}>Try again</button></div>
      </div>
    )
  }
  const [q, options] = QUIZ[i]
  return (
    <div className="stack-s">
      <div className="bar" aria-hidden="true"><i style={{ width: `${(i / QUIZ.length) * 100}%` }} /></div>
      <p className="tiny muted">Question {i + 1} of {QUIZ.length}</p>
      <p className="try-q">{q}</p>
      {options.map((o, k) => <button key={`${i}-${o}`} type="button" className="opt" onClick={() => setAnswers([...answers, k])}>{o}</button>)}
    </div>
  )
}

const TEXT = 'Learning a language is like training for a race. A short run every day helps more than one long run each month. Read a little, say it out loud, and notice one new word. Small steps feel slow at first, but they add up quickly.'.split(' ')
const PACES = [['Slow', 100], ['Normal', 180], ['Fast', 300]] as const

function PaceTry({ active }: { active: boolean }) {
  const [wpm, setWpm] = useState(180), [at, setAt] = useState(-1), [on, setOn] = useState(false)
  useEffect(() => { if (!active) setOn(false) }, [active])
  useEffect(() => {
    if (!on) return
    if (at >= TEXT.length - 1) { setOn(false); return }
    const t = window.setTimeout(() => setAt(at + 1), 60000 / wpm)
    return () => clearTimeout(t)
  }, [on, at, wpm])
  return (
    <div className="stack-s">
      <div className="row wrap gap-s">{PACES.map(([l, v]) => <button key={l} type="button" className={`chip ${wpm === v ? 'on' : ''}`} aria-pressed={wpm === v} onClick={() => setWpm(v)}>{l} · {v} wpm</button>)}</div>
      <p className="pace-text">{TEXT.map((w, i) => <span key={i} className={i === at ? 'now' : ''}>{w} </span>)}</p>
      <button type="button" className="btn primary" onClick={() => { if (!on && at >= TEXT.length - 1) setAt(-1); setOn(!on) }}><Icon n={on ? 'pause' : 'play'} size={18} /> {on ? 'Pause' : 'Start reading'}</button>
    </div>
  )
}

function WordTry() {
  const [i, setI] = useState(0), [open, setOpen] = useState(false)
  const word = WORDS[i % WORDS.length]
  const canSpeak = 'speechSynthesis' in window
  const say = () => { const u = new SpeechSynthesisUtterance(word.w); u.lang = 'en-GB'; speechSynthesis.cancel(); speechSynthesis.speak(u) }
  return (
    <div className="stack-s center">
      <button type="button" className="flip" onClick={() => setOpen(!open)} aria-live="polite"><b>{word.w}</b><span>{open ? word.bn : 'Tap for the Bangla meaning'}</span></button>
      <div className="row wrap gap-s" style={{ justifyContent: 'center' }}>
        {canSpeak && <button type="button" className="btn outline" onClick={say}><Icon n="volume" size={18} /> Hear it</button>}
        <button type="button" className="btn primary" onClick={() => { setI(i + 1); setOpen(false) }}>Next word</button>
      </div>
      <p className="tiny muted">From the {WORDS.length}-word starter list.</p>
    </div>
  )
}

const SENTENCES = ['I usually study English after dinner', 'She has never been to another country', 'If I practise daily I will improve', 'My friend speaks more confidently than me', 'We were watching a film when he called']
// a fixed shuffle: every other word first, so the order is mixed but the same on each visit
const mix = (w: string[]) => [...w.keys()].sort((a, b) => ((a * 5 + 3) % w.length) - ((b * 5 + 3) % w.length) || b - a)

function BuildTry() {
  const [n, setN] = useState(0), [picked, setPicked] = useState<number[]>([]), [streak, setStreak] = useState(0)
  const words = SENTENCES[n % SENTENCES.length].split(' '), order = mix(words)
  const full = picked.length === words.length, right = full && picked.map((i) => words[i]).join(' ') === words.join(' ')
  const pick = (i: number) => { const next = [...picked, i]; setPicked(next); if (next.length === words.length) setStreak(next.map((k) => words[k]).join(' ') === words.join(' ') ? streak + 1 : 0) }
  return (
    <div className="stack-s">
      <div className="row between gap-s"><p className="small muted">Tap the words in the right order.</p><span className="tag">{streak} in a row</span></div>
      <div className={`build-line ${full ? (right ? 'good' : 'bad') : ''}`} aria-live="polite">{picked.map((i, k) => <button key={i} type="button" className="chip on" onClick={() => !full && setPicked(picked.filter((_, x) => x !== k))}>{words[i]}</button>)}</div>
      <div className="row wrap gap-s">{order.filter((i) => !picked.includes(i)).map((i) => <button key={i} type="button" className="chip build-word" onClick={() => pick(i)}>{words[i]}</button>)}</div>
      {full && <div className={right ? 'okmsg' : 'err'} role="status">{right ? 'Correct. Now say it out loud.' : `Not yet. It is: ${words.join(' ')}.`}</div>}
      <div className="row gap-s">{full && !right && <button type="button" className="btn outline" onClick={() => setPicked([])}>Try again</button>}<button type="button" className="btn primary" onClick={() => { setPicked([]); setN(n + 1) }}>Next sentence</button></div>
    </div>
  )
}

function CountTry() {
  const [text, setText] = useState(''), [goal, setGoal] = useState(150)
  const words = text.trim() ? text.trim().split(/\s+/) : []
  const sentences = text.split(/[.!?]+/).filter((x) => x.trim()).length
  const unique = new Set(words.map((w) => w.toLowerCase().replace(/[^a-z']/g, '')).filter(Boolean)).size
  return (
    <div className="stack-s">
      <div className="row wrap gap-s">{[150, 250].map((g) => <button key={g} type="button" className={`chip ${goal === g ? 'on' : ''}`} aria-pressed={goal === g} onClick={() => setGoal(g)}>Task {g === 150 ? 1 : 2} · {g} words</button>)}</div>
      <textarea className="textarea" rows={5} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a few sentences about your day" aria-label="Try writing" />
      <div className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (words.length / goal) * 100)}%` }} /></div>
      <p className="small"><b data-testid="wordcount">{words.length}</b> words, <b>{sentences}</b> sentences, <b>{unique}</b> different words. This counter is not a band score.</p>
    </div>
  )
}

// Written for Fluently in the style of a Part 2 long turn. They are practice prompts, not real exam questions.
const CARDS: [string, string[]][] = [
  ['Describe a person who helped you learn something', ['who the person is', 'what you learned', 'how they helped', 'why you remember it']],
  ['Describe a place where you like to study', ['where it is', 'when you go there', 'what you do there', 'why it helps you']],
  ['Describe an app you use often', ['what it is', 'how you found it', 'what you use it for', 'why you like it']],
  ['Describe a trip you would like to take', ['where you would go', 'who you would go with', 'what you would do', 'why this place']],
  ['Describe a skill you want to have', ['what the skill is', 'why you want it', 'how you would learn it', 'how it would change things']],
  ['Describe a day when you felt proud', ['what happened', 'where you were', 'who was there', 'why you felt proud']],
  ['Describe a film or series that taught you something', ['what it is', 'what it is about', 'what you learned', 'who should watch it']],
  ['Describe a food from your home town', ['what it is', 'how it is made', 'when people eat it', 'why it matters to you']],
]
const PREP = 60, TALK = 120
/** A cue card that lives only in memory, so a visitor's try leaves nothing behind. */
function CueTry() {
  const [n, setN] = useState(0), [phase, setPhase] = useState<'idle' | 'prep' | 'talk' | 'done'>('idle'), [end, setEnd] = useState(0), [left, setLeft] = useState(PREP)
  useEffect(() => {
    if (phase !== 'prep' && phase !== 'talk') return
    // counts from the clock, so a tab in the background does not drift
    const t = window.setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000))
      setLeft(s)
      if (s > 0) return
      if (phase === 'prep') { setPhase('talk'); setEnd(Date.now() + TALK * 1000); setLeft(TALK) } else setPhase('done')
    }, 250)
    return () => clearInterval(t)
  }, [phase, end])
  const reset = () => { setPhase('idle'); setLeft(PREP) }
  const [title, points] = CARDS[n]
  return (
    <div className="stack-s">
      <div className="cue-card"><b>{title}</b><p className="small">You should say:</p><ul className="small">{points.map((p) => <li key={p}>{p}</li>)}</ul></div>
      <div className="cue-clock"><span>{{ idle: '1 minute to plan', prep: 'Plan your answer', talk: 'Speak now', done: 'Time is up. Well done.' }[phase]}</span><b role="timer">{fmtClock(left)}</b></div>
      <div className="row wrap gap-s">
        <button type="button" className="btn primary" onClick={() => { if (phase === 'idle') { setPhase('prep'); setEnd(Date.now() + PREP * 1000) } else reset() }}>{phase === 'idle' ? 'Start planning' : 'Reset'}</button>
        <button type="button" className="btn outline" onClick={() => { reset(); setN((n + 1) % CARDS.length) }}>Another card</button>
      </div>
    </div>
  )
}

const TOOLS = ['Level check', 'Sentence game', 'Reading speed', 'Word cards', 'Word counter', 'Cue card'] as const
export function TryIt({ join }: { join: string }) {
  const [t, setT] = useState<(typeof TOOLS)[number]>('Level check')
  const [seen, setSeen] = useState<string[]>(['Level check'])
  const pick = (x: (typeof TOOLS)[number]) => { setT(x); if (!seen.includes(x)) setSeen([...seen, x]) }
  const view = (x: (typeof TOOLS)[number]) => x === 'Level check' ? <LevelCheck join={join} /> : x === 'Sentence game' ? <BuildTry /> : x === 'Reading speed' ? <PaceTry active={t === x} /> : x === 'Word cards' ? <WordTry /> : x === 'Word counter' ? <CountTry /> : <CueTry />
  return (
    <div className="try card">
      <div className="seg try-tabs" role="tablist" aria-label="Free tools">{TOOLS.map((x) => <button key={x} type="button" role="tab" aria-selected={t === x} className={t === x ? 'on' : ''} onClick={() => pick(x)}>{x}</button>)}</div>
      <p className="tiny muted">{seen.length} of {TOOLS.length} tried</p>
      {/* a tool stays mounted once opened, so switching tabs keeps answers and typed text */}
      {TOOLS.filter((x) => seen.includes(x)).map((x) => <div key={x} role="tabpanel" hidden={t !== x}>{view(x)}</div>)}
    </div>
  )
}
