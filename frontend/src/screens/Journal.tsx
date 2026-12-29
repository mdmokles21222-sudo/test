import { useEffect, useState } from 'react'
import { usePlanner } from '../lib/planner'
import { today } from '../lib/plan'
import { PageTitle } from '../ui/Shell'
import { Btn } from '../ui/kit'
import { useToast } from '../lib/toast'

export function Journal() {
  const p = usePlanner(), { toast } = useToast()
  const [date, setDate] = useState(today())
  const [text, setText] = useState(p.s.notes[today()] || '')
  useEffect(() => { setText(p.s.notes[date] || '') }, [date])
  const dates = Object.keys(p.s.notes).filter((d) => p.s.notes[d]).sort().reverse()
  return (
    <div className="stack screen-in">
      <PageTitle title="Journal" sub="Mistakes, new sentences, how you feel" back="/more" />
      <div className="card stack-s">
        <input className="input" type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Date" />
        <textarea className="textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder="Today I learned... My mistake was... A new sentence I made..." aria-label="Journal entry" />
        <Btn onClick={() => { p.saveNote(date, text.trim()); toast('Saved', 'good') }}>Save note</Btn>
      </div>
      {dates.length > 0 && <h2 className="h2">Earlier notes</h2>}
      <div className="stack-s">{dates.map((d) => <button key={d} className="card flat tap" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => { setDate(d); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><b className="small">{d}</b><p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>{p.s.notes[d].slice(0, 160)}{p.s.notes[d].length > 160 ? '...' : ''}</p></button>)}</div>
    </div>
  )
}
