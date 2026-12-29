import { useEffect, useState } from 'react'
import { get, post, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { usePlanner } from '../lib/planner'
import { Link, useRouter } from '../lib/router'
import { useAttempt, type Attempt as AttemptT } from '../lib/mockAttempt'
import { SkillHero } from '../ui/SkillHero'
import { Btn, Skeleton, Empty, useCelebration, Celebrate } from '../ui/kit'
import { Icon } from '../ui/Icon'
import { MockHero } from '../ui/MockHero'
import { ShareScore } from '../ui/ShareScore'
import { MockPt } from '../ui/MockChart'
import { MockListening } from './MockListening'
import { MockReading } from './MockReading'
import { MockWriting } from './MockWriting'
import { MockSpeaking } from './MockSpeaking'

const SECTIONS = [
  { k: 'L', to: '/mock/listening', name: 'Listening', icon: 'headphones', color: '#2f6bff', info: '4 recordings, 40 questions, about 35 minutes' },
  { k: 'R', to: '/mock/reading', name: 'Reading', icon: 'book', color: '#2fb457', info: '3 passages, 40 questions, 60 minutes' },
  { k: 'W', to: '/mock/writing', name: 'Writing', icon: 'pen', color: '#ff7a1a', info: '2 tasks, 60 minutes' },
  { k: 'S', to: '/mock/speaking', name: 'Speaking', icon: 'mic', color: '#8a5cf6', info: '3 parts with an examiner, 11 to 14 minutes' },
] as const
const TIPS: Record<string, string> = {
  L: 'Practise Listening with the Listening tab: read the questions before the audio starts and write answers while you listen.',
  R: 'Practise Reading with the Reading tab: skim for the topic first, then find the answer sentence for each question.',
  W: 'Practise Writing with the Writing tab: plan for two minutes, then check your mistakes and compare with the improved version.',
  S: 'Practise Speaking with a character in the Speaking tab: talk for two minutes on any topic and add a reason and an example to each answer.',
}

export function Mock({ sub }: { sub?: string }) {
  if (sub === 'listening') return <MockListening />
  if (sub === 'reading') return <MockReading />
  if (sub === 'writing') return <MockWriting />
  if (sub === 'speaking') return <MockSpeaking />
  return <MockHub />
}

function MockHub() {
  const { isAdmin } = useAuth(), p = usePlanner(), { go } = useRouter(), { a, begin, clear, update } = useAttempt(), cel = useCelebration()
  const [avail, setAvail] = useState<number | null>(null), [err, setErr] = useState(''), [confirmNew, setConfirmNew] = useState(false), [starting, setStarting] = useState(false)
  useEffect(() => { get('/api/mock/status').then((j) => setAvail(j.available)).catch((e) => setErr(e instanceof ApiError ? e.message : 'Could not load the mock test.')) }, [])
  // Students never choose: the server hands out a random mock they have not finished yet.
  async function startNow() {
    setStarting(true); setErr('')
    try { const j = await post('/api/mock/start'); begin(j.id, j.title) } catch (e) { setErr(e instanceof ApiError ? e.message : 'Could not start the mock test. Please try again.') } finally { setStarting(false) }
  }

  // all four bands are in: work out the overall band once, then save it to the progress history
  useEffect(() => {
    if (!a || !a.L || !a.R || !a.W || !a.S || a.saved) return
    let live = true
    post('/api/mock/overall', { L: a.L.band, R: a.R.band, W: a.W.band, S: a.S.band, mockId: a.mockId }).then((j) => {
      if (!live) return
      const done = update({ overall: j.overall, saved: true })
      if (done) { p.addMock({ L: a.L!.band, R: a.R!.band, W: a.W!.band, S: a.S!.band }, j.overall); cel.fire('Mock test complete!', `Overall band ${j.overall}. Saved to your progress.`) }
    }).catch((e) => setErr(e instanceof ApiError ? e.message : 'Could not work out your overall band. Please reopen this page.'))
    return () => { live = false }
  }, [a?.L, a?.R, a?.W, a?.S, a?.saved]) // eslint-disable-line react-hooks/exhaustive-deps

  const pts: MockPt[] = p.s.mocks.map((m) => ({ d: m.d, L: m.L, R: m.R, W: m.W, S: m.S, o: m.o }))
  return (
    <div className="stack screen-in">
      <SkillHero kind="mock" title="Mock Test" sub="A full IELTS-style test: Listening, Reading, Writing and Speaking, then one honest overall band." chips={['4 parts', 'About 2 h 45 min', 'Stop and continue any time']} />
      {err && <div className="err" role="alert">{err}</div>}
      {!a ? <Start avail={avail} isAdmin={isAdmin} starting={starting} onStart={startNow} /> : <AttemptView a={a} target={p.s.target} onNew={() => { if (confirmNew) { clear(); setConfirmNew(false) } else setConfirmNew(true) }} confirmNew={confirmNew} cancelNew={() => setConfirmNew(false)} go={go} />}
      {pts.length > 0 && <Link to="/progress" className="card row gap tap" style={{ color: 'inherit' }}><div className="grow"><div className="bold">Your mock score graph</div><div className="small muted">Latest overall band {pts[pts.length - 1].o} · tap to see every test and the four skill scores</div></div><Icon n="right" /></Link>}
      <p className="tiny muted center">Bands are estimates. The papers are AI-written practice tests, not official IELTS papers, so treat each band as a guide (it can be about half a band off). Speaking is approximate: your pronunciation cannot be measured from text.</p>
      <Celebrate show={!!cel.c} title={cel.c?.title || ''} text={cel.c?.text || ''} onClose={cel.clear} />
    </div>
  )
}

function Start({ avail, isAdmin, starting, onStart }: { avail: number | null; isAdmin: boolean; starting: boolean; onStart: () => void }) {
  if (avail === null) return <Skeleton h={220} />
  if (!avail) return <Empty icon="📝" title="No mock test is ready yet" text={isAdmin ? 'Build one in Admin, Mock tests. It takes a few minutes.' : 'Your teacher is preparing the next mock test. Please check back soon.'} />
  return (
    <div className="stack-s">
      <MockHero />
      <div className="road">{SECTIONS.map((s, i) => <div key={s.k} className="pick" style={{ cursor: 'default' }}><span className="ico-box" style={{ color: `var(--${s.name.toLowerCase()})` }}><Icon n={s.icon} size={22} /></span><span className="grow"><b>{i + 1}. {s.name}</b><small>{s.info}</small></span></div>)}</div>
      <div className="card stack-s"><h2 className="h2">Before you start</h2>
        <p className="small">The whole test takes about <b>2 hours 45 minutes</b>. You do not have to do it in one go: finish one part, leave, and come back later. Each part has its own timer once you open it, so pick a quiet time.</p>
        <p className="small muted">You will need headphones for Listening and a microphone for Speaking. You get a test you have not finished yet.</p></div>
      <Btn kind="accent" size="lg" block loading={starting} onClick={onStart}>Start now</Btn>
    </div>
  )
}

function AttemptView({ a, target, onNew, confirmNew, cancelNew, go }: { a: AttemptT; target: number; onNew: () => void; confirmNew: boolean; cancelNew: () => void; go: (to: string) => void }) {
  const done = SECTIONS.filter((s) => a[s.k]).length, all = done === 4
  const bands = { L: a.L?.band, R: a.R?.band, W: a.W?.band, S: a.S?.band }
  const weakest = all ? (Object.entries(bands) as [string, number][]).sort((x, y) => x[1] - y[1])[0][0] : ''
  return (
    <div className="stack-s">
      {!(all && a.overall !== undefined) && <div className="card stack-s"><div className="row between"><b>{a.title}</b><span className="small muted">{done}/4 done</span></div>
        <div className="step-dots" aria-hidden>{SECTIONS.map((s) => <i key={s.k} className={a[s.k] ? 'done' : ''} />)}</div></div>}
      {all && a.overall !== undefined ? <>
        <ShareScore title={a.title} overall={a.overall} bands={SECTIONS.map((s) => ({ name: s.name, color: s.color, band: a[s.k]!.band }))} />
        <div className="card stack-s">
          <p className="small">{a.overall >= target ? `You reached your target of ${target}. Keep practising to stay there.` : `Your target is ${target}. You are ${(target - a.overall).toFixed(1)} away.`}</p>
          <b>Focus on this first: {SECTIONS.find((x) => x.k === weakest)?.name}</b><p className="small">{TIPS[weakest]}</p>
          <Details a={a} />
        </div>
      </> : <>
      {SECTIONS.map((s) => {
        const r = a[s.k]
        return (
          <button key={s.k} className="card tap sec-card" onClick={() => go(s.to)} disabled={!!r}>
            <span className="sec-ico" style={{ background: s.color }}><Icon n={s.icon} size={24} /></span>
            <span className="grow"><b>{s.name}</b><br /><span className="small muted">{r ? (s.k === 'S' ? 'Done (approximate band)' : 'Done') : s.info}</span></span>
            {r ? <span className="band-pill">{r.band}</span> : <span className="btn accent sm">{a.timers?.[s.k === 'L' ? 'listening' : s.k === 'R' ? 'reading' : s.k === 'W' ? 'writing' : 'speaking'] || a.draftL || a.draftR || a.draftW ? 'Continue' : 'Start'}</span>}
          </button>
        )
      })}
      </>}
      {confirmNew
        ? <div className="card flat stack-s"><p className="small">Start a new attempt? The scores of this attempt stay in your history, but you will not be able to reopen the answer review.</p><div className="row gap"><Btn kind="outline" onClick={cancelNew}>Cancel</Btn><Btn kind="danger" onClick={onNew}>Start new</Btn></div></div>
        : <Btn kind="outline" onClick={onNew}>{all ? 'Take another mock test' : 'Cancel this attempt'}</Btn>}
    </div>
  )
}

function Details({ a }: { a: AttemptT }) {
  const wrong = [...(a.L?.review || []).filter((r) => !r.correct).map((r) => ({ ...r, s: 'Listening' })), ...(a.R?.review || []).filter((r) => !r.correct).map((r) => ({ ...r, s: 'Reading' }))]
  return (
    <div className="stack-s" style={{ textAlign: 'left' }}>
      {a.W && <details className="tip"><summary>Writing: what to improve</summary>{[...a.W.t1.improvements, ...a.W.t2.improvements].map((x, i) => <p key={i} className="small">• {x}</p>)}</details>}
      {a.S && <details className="tip"><summary>Speaking: what went well and what to improve</summary>
        {a.S.strengths.map((x, i) => <p key={'s' + i} className="small">+ {x}</p>)}{a.S.improvements.map((x, i) => <p key={'i' + i} className="small">• {x}</p>)}
        {Object.values(a.S.criteria).map((c) => <p key={c.label} className="small"><b>{c.label}: {c.score}</b>{c.estimated ? ' (estimated)' : ''}. {c.note}</p>)}</details>}
      <details className="tip"><summary>Listening and Reading: {wrong.length} questions to review</summary>
        {wrong.slice(0, 40).map((r, i) => (
          <div key={i} className="small" style={{ margin: '8px 0' }}><b>{r.s} {r.part}.{r.index + 1}</b> {r.question}<br />
            <span className="muted">You: {r.yourAnswer >= 0 ? r.options[r.yourAnswer] : 'no answer'}</span><br /><span>Correct: <b>{r.options[r.correctIndex]}</b></span><br /><span className="muted">{r.explanation}</span></div>))}</details>
    </div>
  )
}
