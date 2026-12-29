import { FormEvent, useMemo, useState } from 'react'
import { usePlanner } from '../lib/planner'
import { WORDS, today } from '../lib/plan'
import { Entry, lookupWord } from '../lib/vocab'
import { PageTitle } from '../ui/Shell'
import { Btn, Empty, Skeleton } from '../ui/kit'
import { Icon } from '../ui/Icon'
import { WordCard } from '../ui/WordCard'
import { useToast } from '../lib/toast'

export function Vocab() {
  const p = usePlanner(), { toast } = useToast()
  const [q, setQ] = useState(''), [res, setRes] = useState<Entry | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [adding, setAdding] = useState(false), [w, setW] = useState(''), [m, setM] = useState(''), [s, setS] = useState('')
  const [quiz, setQuiz] = useState<number | null>(null), [show, setShow] = useState(false)
  const todayCount = p.s.vocab.filter((v) => v.d === today()).length
  const dayWord = useMemo(() => WORDS[Math.floor(Date.now() / 864e5) % WORDS.length], [])
  async function search(word: string) {
    const t = word.trim(); if (!t) return
    setQ(t); setBusy(true); setErr(''); setRes(null)
    try { setRes(await lookupWord(t)) } catch (e: any) { setErr(e?.message || 'Could not look this up. Try again.') } finally { setBusy(false) }
  }
  function submit(e: FormEvent) { e.preventDefault(); search(q) }
  function add(e: FormEvent) { e.preventDefault(); if (!w.trim()) return; p.addVocab({ w: w.trim(), m: m.trim(), s: s.trim() }); setW(''); setM(''); setS(''); toast('Word saved', 'good') }
  function nextQ() { if (!p.s.vocab.length) return; setShow(false); setQuiz(Math.floor(Math.random() * p.s.vocab.length)) }
  const qv = quiz !== null ? p.s.vocab[quiz] : null
  return (
    <div className="stack screen-in">
      <PageTitle title="Vocabulary" sub={`Today: ${todayCount} / 10 words`} back="/more" />
      <div className="bar"><i style={{ width: `${Math.min(100, todayCount * 10)}%` }} /></div>
      <form className="card stack-s" onSubmit={submit}>
        <h2 className="h2">Look up a word</h2>
        <p className="small muted">Type in Bangla or English. Bangla gives you the English word; English gives you the Bangla meaning. Synonyms and examples are in English.</p>
        <div className="row gap"><input className="input grow" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. দায়িত্ব or responsibility" aria-label="Word to look up" /><Btn type="submit" loading={busy} disabled={!q.trim()}>Search</Btn></div>
      </form>
      {busy && <div className="card stack-s"><Skeleton h={20} w="40%" /><Skeleton h={14} /><Skeleton h={14} w="70%" /></div>}
      {err && <div className="err">{err}</div>}
      {res && <WordCard e={res} onSearch={search} />}
      <div className="card soft row gap"><div className="grow"><div className="tiny muted bold">WORD OF THE DAY</div><div className="h3">{dayWord.w} <span className="muted" style={{ fontWeight: 500 }}>· {dayWord.bn}</span></div></div><Btn size="sm" onClick={() => search(dayWord.w)}>Open</Btn></div>
      <div className="card stack-s">
        <div className="row between"><h2 className="h2">Quick quiz</h2>{qv ? <Btn kind="ghost" size="sm" onClick={() => setQuiz(null)}>Close</Btn> : <Btn size="sm" onClick={nextQ} disabled={!p.s.vocab.length}>Start</Btn>}</div>
        {!p.s.vocab.length && <p className="small muted">Save a few words first, then test yourself here.</p>}
        {qv && <div className="center stack-s"><div className="h1">{qv.w}</div><p className="muted small">What does it mean? Think first.</p>{show ? <div className="card soft"><b>{qv.m || 'No meaning saved'}</b>{qv.s && <p className="small muted" style={{ marginTop: 4 }}>"{qv.s}"</p>}</div> : <Btn kind="outline" onClick={() => setShow(true)}>Show answer</Btn>}<Btn onClick={nextQ}>Next word</Btn></div>}
      </div>
      <div className="row between"><h2 className="h2">Saved vocabulary ({p.s.vocab.length})</h2><Btn kind="ghost" size="sm" onClick={() => setAdding((v) => !v)}>{adding ? 'Close' : 'Add my own'}</Btn></div>
      {adding && (
        <form className="card stack-s" onSubmit={add}>
          <input className="input" value={w} onChange={(e) => setW(e.target.value)} placeholder="English word" aria-label="English word" required />
          <input className="input" value={m} onChange={(e) => setM(e.target.value)} placeholder="Bangla / English meaning" aria-label="Meaning" />
          <input className="input" value={s} onChange={(e) => setS(e.target.value)} placeholder="Your own sentence" aria-label="Your own sentence" />
          <Btn type="submit"><Icon n="plus" size={18} /> Add</Btn>
        </form>
      )}
      {p.s.vocab.length === 0 ? <Empty icon="📒" title="No words yet" text="Look up a word above and tap Save. 10 words a day is the most reliable habit." /> : (
        <div className="stack-s">{p.s.vocab.map((v, i) => (
          <div key={i} className="card flat row gap"><button className="grow vocab-row" onClick={() => search(v.w)} aria-label={`Look up ${v.w} again`}><b>{v.w}</b> <span className="muted small">{v.m}</span>{v.s && <div className="tiny muted">"{v.s}"</div>}</button><button className="icon-btn" aria-label={`Delete ${v.w}`} onClick={() => p.delVocab(i)}><Icon n="trash" size={18} /></button></div>
        ))}</div>
      )}
    </div>
  )
}
