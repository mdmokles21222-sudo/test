import { useEffect, useRef, useState } from 'react'
import { get, post, ApiError } from '../lib/api'
import { useRouter } from '../lib/router'
import { useAttempt, deadlineFor, fmtClock, ObjRes } from '../lib/mockAttempt'
import { PageTitle } from '../ui/Shell'
import { Btn, Skeleton } from '../ui/kit'
import { McqList } from '../ui/Mcq'

type Passage = { n: number; title: string; passage: string; questions: { question: string; options: string[] }[] }
const MINUTES = 60
const niceError = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')

export function MockReading() {
  const { go } = useRouter(), { a, update } = useAttempt()
  const [ps, setPs] = useState<Passage[] | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false)
  const [ans, setAns] = useState<number[]>(a?.draftR?.ans || []), [tab, setTab] = useState(a?.draftR?.tab || 0)
  const [left, setLeft] = useState(MINUTES * 60)
  const sent = useRef(false)
  useEffect(() => { if (!a) go('/mock', true) }, [a, go])
  useEffect(() => {
    if (!a) return
    get(`/api/mock/${a.mockId}`).then((j) => { setPs(j.mock.reading); setAns((x) => (x.length ? x : Array(j.mock.reading.reduce((n: number, p: Passage) => n + p.questions.length, 0)).fill(-1))) }).catch((e) => setErr(niceError(e)))
  }, [a?.mockId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (a && ans.length) update({ draftR: { ans, tab } }) }, [ans, tab]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!a || !ps) return
    const dl = deadlineFor(a, 'reading', MINUTES)
    const tick = () => setLeft(Math.max(0, Math.round((dl - Date.now()) / 1000)))
    tick(); const t = setInterval(tick, 1000)
    return () => clearInterval(t)
  }, [a?.mockId, !!ps]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (ps && left === 0 && !sent.current) void submit() }, [left, ps]) // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    if (!a || sent.current) return
    sent.current = true; setBusy(true); setErr('')
    try {
      const j = await post(`/api/mock/${a.mockId}/score`, { section: 'reading', answers: ans })
      const R: ObjRes = { band: j.band, raw: j.raw, total: j.total, perPart: j.perPart, review: j.review }
      update({ R, draftR: undefined }); go('/mock', true)
    } catch (e) { sent.current = false; setErr(niceError(e)) } finally { setBusy(false) }
  }
  if (!a) return null
  if (!ps) return <div className="stack"><PageTitle title="Reading" back="/mock" />{err ? <div className="err" role="alert">{err}</div> : <><Skeleton h={60} /><Skeleton h={200} /></>}</div>
  const p = ps[tab], offset = ps.slice(0, tab).reduce((n, x) => n + x.questions.length, 0), unanswered = ans.filter((x) => x < 0).length
  return (
    <div className="stack screen-in">
      <PageTitle title="Reading" sub={`${ans.length - unanswered}/${ans.length} answered`} back="/mock" />
      <div className={`tmr ${left < 300 ? 'low' : ''}`} role="timer"><span>Time left</span><span>{fmtClock(left)}</span></div>
      <div className="scroll-x" role="tablist">{ps.map((x, i) => <button key={i} role="tab" aria-selected={tab === i} className={`chip ${tab === i ? 'on' : ''}`} onClick={() => setTab(i)}>Passage {x.n}</button>)}</div>
      <div className="card stack-s"><h2 className="h2">{p.title}</h2><p className="passage">{p.passage}</p></div>
      <McqList qs={p.questions} ans={ans} offset={offset} onPick={(g, k) => setAns((x) => x.map((v, i) => (i === g ? k : v)))} />
      {err && <div className="err" role="alert">{err}</div>}
      {tab < ps.length - 1 && <Btn size="lg" block onClick={() => { setTab(tab + 1); window.scrollTo({ top: 0 }) }}>Next passage</Btn>}
      {!confirm
        ? <Btn kind="accent" size="lg" block onClick={() => (unanswered ? setConfirm(true) : void submit())} loading={busy}>Submit Reading</Btn>
        : <div className="card flat stack-s"><p><b>{unanswered} question{unanswered > 1 ? 's' : ''} not answered.</b> Submit anyway? Unanswered questions score zero.</p><div className="row gap"><Btn kind="outline" onClick={() => setConfirm(false)}>Keep working</Btn><Btn kind="accent" loading={busy} onClick={() => void submit()}>Submit</Btn></div></div>}
    </div>
  )
}
