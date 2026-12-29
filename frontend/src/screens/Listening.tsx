import { useEffect, useMemo, useRef, useState } from 'react'
import { post, rawFetch, ApiError } from '../lib/api'
import { usePlanner } from '../lib/planner'
import { RESOURCES, fmtClock } from '../lib/plan'
import { PageTitle } from '../ui/Shell'
import { SkillHero } from '../ui/SkillHero'
import { Btn, Ring, Skeleton, Celebrate, useCelebration } from '../ui/kit'
import { Icon } from '../ui/Icon'
import { WordSheet } from '../ui/WordSheet'
import { TapText } from '../ui/TapText'
import { tick, success } from '../lib/haptics'
import { useScreenVisible } from '../lib/visible'

type Ex = { id: string; title: string; context: string; contextLabel: string; level: number; speakers: string[]; estimatedSeconds: number; questions: { question: string; options: string[] }[]; label: string }
type Res = { correct: number; total: number; percent: number; results: { index: number; correct: boolean; yourAnswer: string; correctAnswer: string; explanation: string; evidence?: string; evidenceLine?: string }[]; transcript: { speaker: string; text: string }[]; label: string }
const CONTEXTS: [string, string][] = [['everyday_conversation', 'Everyday talk'], ['university_discussion', 'University'], ['travel', 'Travel'], ['academic_lecture', 'Lecture'], ['announcement', 'Announcement'], ['ielts_section', 'IELTS-style']]
const LEVELS = ['Easy', 'Medium', 'Hard', 'Very hard']
const LABEL = 'AI-generated practice audio - not an official IELTS recording'
const RECENT = 'fluently_listening_recent'
const recent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT) || '[]') } catch { return [] } }
const remember = (t: string) => { try { localStorage.setItem(RECENT, JSON.stringify([t, ...recent()].slice(0, 8))) } catch { /* ignore */ } }
const niceError = (e: unknown) => e instanceof ApiError ? (e.status === 429 ? `Please wait ${e.retryAfter || 30} seconds and try again.` : e.status === 404 ? 'This exercise has expired. Please make a new one.' : e.status === 502 ? 'The audio could not be made just now. Please try again.' : e.message) : 'Could not reach the server. Check your internet.'
// Links come from the curated list already in the app. They open the original sites in a new tab; nothing is copied or embedded.
const OFFICIAL = RESOURCES.filter((r) => r.tags.includes('listening') && /^Official|^Free$/.test(r.type) && !r.u.includes('google.com') && !r.u.includes('youtube.com'))

export function Listening() {
  const p = usePlanner(), cel = useCelebration()
  const [stage, setStage] = useState<'setup' | 'listen' | 'result'>('setup')
  const [level, setLevel] = useState(2)
  const [ex, setEx] = useState<Ex | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [res, setRes] = useState<Res | null>(null)
  async function generate() {
    setBusy(true); setErr('')
    // the topic type moves on by itself, so every new exercise is a different kind
    let turn = Math.floor(Math.random() * CONTEXTS.length)
    try { turn = Number(localStorage.getItem('fluently_listening_turn') ?? turn); localStorage.setItem('fluently_listening_turn', String(turn + 1)) } catch { /* ignore */ }
    try { const j = await post('/api/listening-generate', { context: CONTEXTS[turn % CONTEXTS.length][0], level, recentTitles: recent() }); remember(j.title); setEx(j as Ex); setRes(null); setStage('listen') }
    catch (e) { setErr(niceError(e)) } finally { setBusy(false) }
  }
  if (stage === 'listen' && ex) return <Session ex={ex} onExit={() => setStage('setup')} onResult={(r) => { setRes(r); void post('/api/bank/complete', { id: ex.id }).catch(() => {}); p.addListening({ correct: r.correct, total: r.total }); if (r.correct === r.total) cel.fire('Perfect listening!', 'Every answer right. Your ears are getting sharp.'); else success(); setStage('result') }} />
  if (stage === 'result' && ex && res) return <ResultView ex={ex} r={res} again={() => setStage('setup')} cel={cel} />
  return (
    <div className="stack screen-in">
      <SkillHero kind="listening" title="Listening" sub="Listen once or twice, then answer. The script stays hidden until you finish." chips={p.s.listenings?.length ? [`${p.s.listenings.length} finished`] : ['Put your headphones on']} />
      <div className="stack-s"><h2 className="h2">Choose a level</h2>
        <div className="levels" role="radiogroup" aria-label="Level">{LEVELS.map((l, i) => <button key={l} role="radio" aria-checked={level === i + 1} className={`pick tap ${level === i + 1 ? 'sel' : ''}`} onClick={() => { tick(); setLevel(i + 1) }}><span className="meter" aria-hidden="true">{[0, 1, 2, 3].map((k) => <i key={k} className={k <= i ? 'on' : ''} />)}</span><b>{l}</b></button>)}</div></div>
      <div className="steps3"><div><b>1</b>Listen</div><div><b>2</b>Answer</div><div><b>3</b>Read the script</div></div>
      <div className="card stack-s">
        <Btn kind="accent" size="lg" block loading={busy} onClick={generate}><Icon n="headphones" size={20} /> {busy ? 'Preparing...' : 'Make a listening exercise'}</Btn>
        {busy && <div className="stack-s"><Skeleton h={14} /><Skeleton h={14} w="80%" /></div>}
        {err && <div className="err" role="alert">{err}</div>}
      </div>
      <p className="tiny muted center">{LABEL}.</p>
      <div className="stack-s"><h2 className="h2">Free official resources</h2><p className="small muted">For real exam-style audio, use these. They open the original site in a new tab.</p>
        {OFFICIAL.map((r) => <a key={r.n} className="card flat row gap tap" href={r.u} target="_blank" rel="noopener noreferrer"><span className="ico-box"><Icon n="link" size={22} /></span><span className="grow"><b>{r.n}</b><br /><span className="small muted">{r.type}</span></span><Icon n="right" size={18} /></a>)}</div>
      <Celebrate show={!!cel.c} title={cel.c?.title || ''} text={cel.c?.text || ''} onClose={cel.clear} />
    </div>
  )
}

function Session({ ex, onExit, onResult }: { ex: Ex; onExit: () => void; onResult: (r: Res) => void }) {
  const [url, setUrl] = useState(''), [loading, setLoading] = useState(true), [err, setErr] = useState(''), [tryN, setTryN] = useState(0)
  const [ans, setAns] = useState<number[]>(() => ex.questions.map(() => -1)), [sending, setSending] = useState(false), [serr, setSerr] = useState('')
  useEffect(() => {
    let live = true, made = ''
    setLoading(true); setErr('')
    ;(async () => {
      try {
        const r = await rawFetch(`/api/listening-audio/${encodeURIComponent(ex.id)}`)
        if (!r.ok) { let m = ''; try { m = (await r.json()).error } catch { /* not json */ } throw new ApiError(m || 'The audio could not be made.', r.status) }
        const b = await r.blob(); made = URL.createObjectURL(b); if (live) setUrl(made)
      } catch (e) { if (live) setErr(niceError(e)) } finally { if (live) setLoading(false) }
    })()
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [ex.id, tryN])
  const answered = ans.filter((x) => x >= 0).length
  async function submit() {
    setSending(true); setSerr('')
    try { onResult(await post('/api/listening-eval', { id: ex.id, answers: ans })) } catch (e) { setSerr(niceError(e)) } finally { setSending(false) }
  }
  return (
    <div className="stack screen-in">
      <PageTitle title={ex.title} sub={`${ex.contextLabel} · ${LEVELS[ex.level - 1]} · ${ex.speakers.length} speaker${ex.speakers.length > 1 ? 's' : ''}`} right={<button className="icon-btn" onClick={onExit} aria-label="Close"><Icon n="x" /></button>} />
      {loading ? <div className="card stack-s"><b>Making your audio...</b><p className="small muted">This can take up to a minute. Please keep this screen open.</p><Skeleton h={56} /></div>
        : err ? <div className="card stack-s"><div className="err" role="alert">{err}</div>{/expired/.test(err) ? <Btn onClick={onExit}>Make a new exercise</Btn> : <Btn onClick={() => setTryN((n) => n + 1)}>Try again</Btn>}</div>
          : <Player src={url} />}
      <p className="tiny muted center">{ex.label || LABEL}</p>
      <h2 className="h2">Questions <span className="small muted">({answered}/{ex.questions.length} answered)</span></h2>
      {ex.questions.map((q, qi) => (
        <div key={qi} className="card stack-s"><p className="h3" style={{ lineHeight: 1.4 }}>{qi + 1}. {q.question}</p>
          {q.options.map((o, k) => <button key={k} className={`opt ${ans[qi] === k ? 'sel' : ''}`} aria-pressed={ans[qi] === k} onClick={() => { tick(); setAns((a) => a.map((v, i) => (i === qi ? k : v))) }}><span className="optk">{'ABCD'[k]}</span><span className="grow">{o}</span></button>)}</div>))}
      {serr && <div className="err" role="alert">{serr}</div>}
      <Btn kind="accent" size="lg" block loading={sending} disabled={answered === 0 || !!err} onClick={submit}>Check my answers</Btn>
      {answered < ex.questions.length && answered > 0 && <p className="tiny muted center">{ex.questions.length - answered} unanswered. They will count as wrong.</p>}
    </div>
  )
}

function Player({ src }: { src: string }) {
  const a = useRef<HTMLAudioElement>(null), visible = useScreenVisible()
  useEffect(() => { if (!visible) a.current?.pause() }, [visible])
  const [playing, setPlaying] = useState(false), [cur, setCur] = useState(0), [dur, setDur] = useState(0), [rate, setRate] = useState(1)
  const toggle = () => { tick(); const el = a.current; if (!el) return; if (el.paused) el.play().catch(() => undefined); else el.pause() }
  const jump = (d: number) => { tick(); const el = a.current; if (el) el.currentTime = Math.max(0, Math.min(el.duration || 0, el.currentTime + d)) }
  const setR = (r: number) => { tick(); setRate(r); if (a.current) a.current.playbackRate = r }
  return (
    <div className="card stack-s audio-card">
      <audio ref={a} src={src} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)} onLoadedMetadata={(e) => setDur(e.currentTarget.duration)} />
      <input type="range" className="seek" min={0} max={dur || 0} step={0.1} value={cur} onChange={(e) => { if (a.current) a.current.currentTime = Number(e.target.value) }} aria-label="Seek" />
      <div className="row between small muted"><span>{fmtClock(Math.floor(cur))}</span><span>{dur ? fmtClock(Math.floor(dur)) : '--:--'}</span></div>
      <div className="row between gap">
        <button className="icon-btn" onClick={() => { tick(); if (a.current) { a.current.currentTime = 0; a.current.play().catch(() => undefined) } }} aria-label="Replay from start"><Icon n="refresh" /></button>
        <button className="icon-btn" onClick={() => jump(-10)} aria-label="Back 10 seconds"><Icon n="left" /></button>
        <button className="play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}><Icon n={playing ? 'pause' : 'play'} size={28} /></button>
        <button className="icon-btn" onClick={() => jump(10)} aria-label="Forward 10 seconds"><Icon n="right" /></button>
        <div className="speedpick">{[0.75, 1, 1.25].map((r) => <button key={r} className={rate === r ? 'on' : ''} onClick={() => setR(r)} aria-label={`Speed ${r}x`} style={{ width: 40, fontSize: '.78rem' }}>{r}x</button>)}</div>
      </div>
    </div>
  )
}

function ResultView({ ex, r, again, cel }: { ex: Ex; r: Res; again: () => void; cel: ReturnType<typeof useCelebration> }) {
  const [word, setWord] = useState<string | null>(null), [sent, setSent] = useState('')
  const wrong = useMemo(() => r.results.filter((x) => !x.correct).length, [r])
  return (
    <div className="stack screen-in">
      <PageTitle title="Your result" sub={ex.title} />
      <div className="card center stack-s"><div style={{ display: 'grid', placeItems: 'center' }}><Ring value={r.correct / Math.max(1, r.total)} size={120} stroke={11} color="var(--good)"><div className="h1">{r.correct}/{r.total}</div></Ring></div>
        <p className="small muted">{wrong === 0 ? 'Perfect. Try a harder level next.' : r.percent >= 50 ? 'Good listening. Read the script below to catch what you missed.' : 'Listening is a skill that grows fast. Try again at an easier level, and replay the audio.'}</p></div>
      <h2 className="h2">Review</h2>
      <div className="stack-s">{r.results.map((x) => (
        <details key={x.index} className="acc" open={!x.correct}><summary><span className="grow"><span className={`dot ${x.correct ? '' : 'bad'}`} style={x.correct ? { background: 'var(--good)' } : undefined} /> Question {x.index + 1}</span><span className={`tag ${x.correct ? 'good' : 'bad'}`}>{x.correct ? 'Correct' : 'Check'}</span></summary>
          <div className="acc-body stack-s small"><div>Your answer: <b>{x.yourAnswer || 'No answer'}</b></div>{!x.correct && <div>Right answer: <b>{x.correctAnswer}</b></div>}<div>{x.explanation}</div>{x.evidence && <div className="card soft">"{x.evidence}"</div>}</div></details>))}</div>
      <h2 className="h2">The script</h2><p className="small muted">Tap any word to see what it means.</p>
      <div className="card stack-s">{r.transcript.map((t, i) => <div key={i}><div className="tiny bold" style={{ color: 'var(--primary)' }}>{t.speaker}</div><div className="reader-txt"><TapText text={t.text} onWord={(w, s) => { setWord(w); setSent(s) }} /></div></div>)}</div>
      <p className="tiny muted center">{r.label || LABEL}.</p>
      <Btn kind="accent" size="lg" block onClick={again}>Another exercise</Btn>
      <WordSheet word={word} sentence={sent} onClose={() => setWord(null)} />
      <Celebrate show={!!cel.c} title={cel.c?.title || ''} text={cel.c?.text || ''} onClose={cel.clear} />
    </div>
  )
}
