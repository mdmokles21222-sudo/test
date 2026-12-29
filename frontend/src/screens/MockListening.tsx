import { useEffect, useRef, useState } from 'react'
import { get, post, rawFetch, ApiError } from '../lib/api'
import { useRouter } from '../lib/router'
import { useAttempt, ObjRes } from '../lib/mockAttempt'
import { PageTitle } from '../ui/Shell'
import { Btn, Skeleton } from '../ui/kit'
import { McqList } from '../ui/Mcq'

type Part = { n: number; title: string; seconds: number; questions: { question: string; options: string[] }[] }
const niceError = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')

export function MockListening() {
  const { go } = useRouter(), { a, update } = useAttempt()
  const [parts, setParts] = useState<Part[] | null>(null), [err, setErr] = useState('')
  const total = parts ? parts.reduce((n, p) => n + p.questions.length, 0) : 0
  const [ans, setAns] = useState<number[]>(a?.draftL?.ans || []), [idx, setIdx] = useState(a?.draftL?.part || 0)
  const [played, setPlayed] = useState<boolean[]>(a?.draftL?.played || [false, false, false, false])
  const [phase, setPhase] = useState<'ready' | 'loading' | 'playing' | 'ended'>('ready')
  const [left, setLeft] = useState(0), [busy, setBusy] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null), url = useRef('')

  useEffect(() => { if (!a) go('/mock', true) }, [a, go])
  useEffect(() => {
    if (!a) return
    get(`/api/mock/${a.mockId}`).then((j) => { setParts(j.mock.listening); setAns((x) => (x.length ? x : Array(j.mock.listening.reduce((n: number, p: Part) => n + p.questions.length, 0)).fill(-1))) })
      .catch((e) => setErr(niceError(e)))
    return () => { audio.current?.pause(); if (url.current) URL.revokeObjectURL(url.current) }
  }, [a?.mockId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (a && ans.length) update({ draftL: { ans, part: idx, played } }) }, [ans, idx, played]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPhase(played[idx] ? 'ended' : 'ready') }, [idx]) // eslint-disable-line react-hooks/exhaustive-deps

  async function play() {
    if (!a || played[idx] || phase !== 'ready') return
    setPhase('loading'); setErr('')
    try {
      const r = await rawFetch(`/api/mock/${a.mockId}/audio/${parts![idx].n}`)
      if (!r.ok) throw new ApiError('The recording could not be loaded. Check your internet and try again.', r.status)
      const b = await r.blob()
      if (url.current) URL.revokeObjectURL(url.current)
      url.current = URL.createObjectURL(b)
      const el = new Audio(url.current); audio.current = el
      el.ontimeupdate = () => setLeft(Math.max(0, Math.round((el.duration || 0) - el.currentTime)))
      el.onended = () => setPhase('ended')
      el.onerror = () => { setErr('The recording stopped. You can continue with the questions.'); setPhase('ended') }
      // the recording plays once, like the real test: from here the student cannot pause or replay it
      setPlayed((p) => p.map((x, i) => (i === idx ? true : x)))
      await el.play(); setPhase('playing')
    } catch (e) { setErr(niceError(e)); setPhase('ready'); setPlayed((p) => p.map((x, i) => (i === idx ? false : x))) }
  }

  async function finish() {
    if (!a) return
    setBusy(true); setErr('')
    try {
      const j = await post(`/api/mock/${a.mockId}/score`, { section: 'listening', answers: ans })
      const L: ObjRes = { band: j.band, raw: j.raw, total: j.total, perPart: j.perPart, review: j.review, transcripts: j.transcripts }
      update({ L, draftL: undefined }); go('/mock', true)
    } catch (e) { setErr(niceError(e)) } finally { setBusy(false) }
  }

  if (!a) return null
  if (!parts) return <div className="stack"><PageTitle title="Listening" back="/mock" />{err ? <div className="err" role="alert">{err}</div> : <><Skeleton h={90} /><Skeleton h={160} /></>}</div>
  const p = parts[idx], offset = parts.slice(0, idx).reduce((n, x) => n + x.questions.length, 0), last = idx === parts.length - 1
  const answered = ans.filter((x) => x >= 0).length
  return (
    <div className="stack screen-in">
      <PageTitle title={`Listening: section ${idx + 1} of ${parts.length}`} sub={`${answered}/${total} answered. Each recording plays once.`} back="/mock" />
      <div className="step-dots" aria-hidden>{parts.map((_, i) => <i key={i} className={i < idx ? 'done' : i === idx ? 'on' : ''} />)}</div>
      <div className="card center calm stack-s" style={{ padding: 18 }}>
        {phase === 'ready' && <><p className="small muted">Read the questions first. When you are ready, press play. You cannot pause or replay, like the real test.</p><Btn kind="accent" size="lg" onClick={play}>Play recording</Btn></>}
        {phase === 'loading' && <><Skeleton h={14} w={160} /><p className="small muted">Loading the recording...</p></>}
        {phase === 'playing' && <><div className="eq" style={{ justifyContent: 'center' }} aria-hidden><i /><i /><i /><i /></div><b role="timer">Playing... {left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left` : ''}</b><p className="small muted">Answer while you listen.</p></>}
        {phase === 'ended' && <p className="small"><b>The recording has finished.</b> Check your answers, then continue.</p>}
      </div>
      {err && <div className="err" role="alert">{err}</div>}
      <McqList qs={p.questions} ans={ans} offset={offset} onPick={(g, k) => setAns((x) => x.map((v, i) => (i === g ? k : v)))} />
      {last
        ? <Btn kind="accent" size="lg" block loading={busy} disabled={phase !== 'ended' && !err} onClick={finish}>Finish Listening and get my band</Btn>
        : <Btn size="lg" block disabled={phase !== 'ended' && !err} onClick={() => { setIdx(idx + 1); window.scrollTo({ top: 0 }) }}>Next section</Btn>}
    </div>
  )
}
