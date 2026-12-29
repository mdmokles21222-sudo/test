import { useEffect, useRef, useState } from 'react'
import { get, post, ApiError } from '../lib/api'
import { useRouter } from '../lib/router'
import { useAttempt, fmtClock, SpeakingRes } from '../lib/mockAttempt'
import { useLiveCall } from '../lib/liveCall'
import { PageTitle } from '../ui/Shell'
import { Btn, Skeleton } from '../ui/kit'
import { Icon } from '../ui/Icon'

type Phase = 'intro' | 'p1' | 'prep' | 'p2' | 'p3' | 'checking'
const PREP = 60, TALK = 120
const partOf = (p: Phase) => (p === 'p1' ? 1 : p === 'prep' || p === 'p2' ? 2 : 3)
const CTRL = {
  p1: '[TEST CONTROL] START PART 1', p2: '[TEST CONTROL] START PART 2', prep: '[TEST CONTROL] PREPARATION TIME OVER',
  end2: '[TEST CONTROL] END PART 2', p3: '[TEST CONTROL] START PART 3', end: '[TEST CONTROL] END TEST',
}
const TITLES: Record<Phase, string> = { intro: 'Before you start', p1: 'Part 1: Introduction and interview', prep: 'Part 2: Think for one minute', p2: 'Part 2: Talk about the topic', p3: 'Part 3: Discussion', checking: 'Checking your answers' }

export function MockSpeaking() {
  const { go } = useRouter(), { a, update } = useAttempt()
  const [cue, setCue] = useState<{ prompt: string; points: string[] } | null>(null), [phase, setPhase] = useState<Phase>('intro'), [err, setErr] = useState(''), [sec, setSec] = useState(0)
  const parts = useRef<Record<number, string>>({ 1: '', 2: '', 3: '' }), phaseRef = useRef<Phase>('intro'), p3Timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const call = useLiveCall({
    voice: 'examiner', extraQuery: a ? `mock=${encodeURIComponent(a.mockId)}` : '', denied: 'Please allow the microphone to take the speaking test. You can change it in your browser settings.',
    onTextIn: (t) => { const k = partOf(phaseRef.current); parts.current[k] = (parts.current[k] + ' ' + t).trim() },
  })
  const { state, speaking, callRef } = call
  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p); setSec(0) }

  useEffect(() => { if (!a) go('/mock', true) }, [a, go])
  useEffect(() => { if (a) get(`/api/mock/${a.mockId}`).then((j) => setCue(j.mock.speaking.cue)).catch((e) => setErr(e instanceof ApiError ? e.message : 'Could not load the test.')) }, [a?.mockId]) // eslint-disable-line react-hooks/exhaustive-deps
  // the examiner starts Part 1 as soon as the line is open
  useEffect(() => { if (state === 'live' && phase === 'intro') { call.send(CTRL.p1); setP('p1') } }, [state]) // eslint-disable-line react-hooks/exhaustive-deps
  // one-second clock for the current phase
  useEffect(() => { if (state !== 'live') return; const t = setInterval(() => setSec((x) => x + 1), 1000); return () => clearInterval(t) }, [state, phase])
  useEffect(() => { if (phase === 'prep' && sec >= PREP) readyToTalk() }, [sec, phase]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (phase === 'p2' && sec >= TALK + 15) finishPart2() }, [sec, phase]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (state === 'ended' && phase !== 'intro' && phase !== 'checking' && !err) setErr(call.msg || 'The call ended before the test was finished. You can start the speaking test again.') }, [state]) // eslint-disable-line react-hooks/exhaustive-deps

  function toPart2() { call.send(CTRL.p2); setP('prep') }
  function readyToTalk() { if (phaseRef.current !== 'prep') return; call.send(CTRL.prep); setP('p2') }
  function finishPart2() {
    if (phaseRef.current !== 'p2') return
    call.send(CTRL.end2); setP('p3')
    p3Timer.current = setTimeout(() => { p3Timer.current = null; call.send(CTRL.p3) }, 2500) // let the examiner finish "Thank you" first
  }
  async function finishTest() {
    if (!a || phaseRef.current === 'checking') return
    if (p3Timer.current) { clearTimeout(p3Timer.current); p3Timer.current = null; call.send(CTRL.p3) } // never send END TEST before START PART 3
    call.send(CTRL.end); setP('checking'); setErr('')
    await new Promise((r) => setTimeout(r, 3500)) // let the examiner say goodbye
    const speechSeconds = call.speechSeconds()
    call.end()
    try {
      const body = { parts: [1, 2, 3].map((k) => ({ part: k, text: parts.current[k] })).filter((x) => x.text), speechSeconds }
      const j = await post(`/api/mock/${a.mockId}/speaking-eval`, body)
      const crit: SpeakingRes['criteria'] = {}
      for (const [k, v] of Object.entries<any>(j.criteria)) crit[k] = { label: v.label, score: v.score, note: v.note, estimated: v.estimated }
      update({ S: { band: j.overall, criteria: crit, strengths: j.strengths, improvements: j.improvements, wordCount: j.wordCount, capApplied: j.capApplied } })
      go('/mock', true)
    } catch (e) {
      setP('intro'); setErr(e instanceof ApiError ? e.message : 'Something went wrong while checking your speaking. Please try again.')
      parts.current = { 1: '', 2: '', 3: '' }
    }
  }

  if (!a) return null
  const live = state === 'live', busy = state === 'connecting'
  const rem = (n: number) => fmtClock(n - sec)
  return (
    <div className="stack screen-in">
      <PageTitle title="Speaking test" sub="About 11 to 14 minutes with an examiner." back="/mock" />
      {!cue && !err ? <Skeleton h={160} /> : (
        <div className="card center calm" style={{ padding: '18px 16px 22px' }}>
          {(live || busy) && <div className="statusline"><span className={`cdot ${live ? (speaking ? 'talk' : '') : 'off'}`} />{live ? 'Online' : 'Connecting'}</div>}
          <div ref={callRef} className={`call ${live ? (speaking ? 'talk' : 'listen') : 'idle'}`} aria-hidden>
            <span className="ring r3" /><span className="ring r2" /><span className="ring r1" />
            <div className={`orb ${speaking ? 'talk' : ''}`}><span className="av">C</span></div>
          </div>
          <h2 className="h2" style={{ marginTop: 6 }} aria-live="polite">{busy ? 'Connecting...' : live ? (speaking ? 'Examiner speaking' : 'Listening') : TITLES[phase]}</h2>
          <p className="muted" style={{ fontWeight: 700 }}>{live || busy ? 'You are talking with James Clarke, IELTS Examiner' : 'Examiner: James Clarke'}</p>
          {live && <p className="small muted">{TITLES[phase]}{phase === 'prep' ? ` · ${rem(PREP)}` : phase === 'p2' ? ` · ${rem(TALK)}` : ''}</p>}
        </div>
      )}
      {phase === 'intro' && !live && !busy && (
        <div className="card stack-s">
          <h2 className="h2">How this works</h2>
          <ul className="small stack-s" style={{ paddingLeft: 18 }}>
            <li>Part 1: the examiner asks you short questions about yourself.</li><li>Part 2: you get a topic card and one minute to think, then talk for up to two minutes.</li><li>Part 3: a short discussion about bigger ideas.</li>
          </ul>
          <p className="small muted">The examiner is formal and does not give feedback during the test, like the real one. You get your band afterwards. Find a quiet place and use headphones if you can.</p>
          <Btn kind="accent" size="lg" block disabled={!cue} onClick={() => { parts.current = { 1: '', 2: '', 3: '' }; setErr(''); call.start() }}><Icon n="mic" size={20} /> Begin speaking test</Btn>
        </div>
      )}
      {(phase === 'prep' || phase === 'p2') && cue && (
        <div className="cue stack-s"><b>{cue.prompt}</b><p className="small">You should say:</p><ul className="small" style={{ paddingLeft: 18 }}>{cue.points.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
      )}
      {live && phase === 'p1' && <Btn size="lg" block onClick={toPart2}>Move to Part 2</Btn>}
      {live && phase === 'prep' && <Btn size="lg" block onClick={readyToTalk}>I am ready to talk</Btn>}
      {live && phase === 'p2' && <Btn size="lg" block onClick={finishPart2}>I have finished my answer</Btn>}
      {live && phase === 'p3' && <Btn kind="accent" size="lg" block onClick={finishTest}>Finish the test and get my band</Btn>}
      {phase === 'checking' && <div className="card stack-s center"><Skeleton h={14} w={180} /><p className="small muted">Checking your answers. This takes a few seconds.</p></div>}
      {(call.msg || err) && <div className="err" role="alert">{call.msg || err}</div>}
      {live && phase !== 'checking' && <Btn kind="outline" onClick={() => { call.end(); setP('intro'); setErr('Test stopped. Nothing was saved. You can start again.') }}>Stop the test</Btn>}
    </div>
  )
}
