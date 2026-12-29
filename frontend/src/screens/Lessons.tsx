import { useMemo, useState } from 'react'
import { usePlanner } from '../lib/planner'
import { LESSONS } from '../lib/plan'
import { PageTitle } from '../ui/Shell'
import { Icon } from '../ui/Icon'
import { Empty } from '../ui/kit'
import { success } from '../lib/haptics'

const TYPES = ['All', ...Array.from(new Set(LESSONS.map((l) => l[1])))]
export function Lessons() {
  const p = usePlanner()
  const [q, setQ] = useState(''), [type, setType] = useState('All'), [st, setSt] = useState<'all' | 'todo' | 'done'>('all')
  const list = useMemo(() => LESSONS.map((l, i) => ({ l, i })).filter(({ l, i }) => {
    const d = p.s.lessons.includes(i)
    return (type === 'All' || l[1] === type) && (st === 'all' || (st === 'done') === d) && (!q.trim() || l.join(' ').toLowerCase().includes(q.trim().toLowerCase()))
  }), [q, type, st, p.s.lessons])
  const pct = Math.round((p.s.lessons.length / LESSONS.length) * 100)
  return (
    <div className="stack screen-in">
      <PageTitle title="Foundation lessons" sub={`${p.s.lessons.length} of ${LESSONS.length} done`} back="/more" />
      <div className="bar"><i style={{ width: `${pct}%` }} /></div>
      <div className="row" style={{ position: 'relative' }}><span style={{ position: 'absolute', left: 14, color: 'var(--muted)' }}><Icon n="search" size={18} /></span><input className="input" style={{ paddingLeft: 42 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lessons" aria-label="Search lessons" /></div>
      <div className="scroll-x">{TYPES.map((t) => <button key={t} className={`chip ${type === t ? 'on' : ''}`} onClick={() => setType(t)}>{t}</button>)}</div>
      <div className="seg" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>{(['all', 'todo', 'done'] as const).map((k) => <button key={k} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{{ all: 'All', todo: 'To do', done: 'Done' }[k]}</button>)}</div>
      {list.length === 0 && <Empty icon="🔎" title="No lessons match" text="Try another word or filter." />}
      <div className="stack-s">
        {list.map(({ l, i }) => {
          const d = p.s.lessons.includes(i)
          return (
            <details key={i} className="acc">
              <summary><span className="row gap grow"><button className={`tick ${d ? '' : ''}`} style={d ? { background: 'var(--good)', borderColor: 'var(--good)', color: '#fff' } : undefined} aria-label={d ? 'Mark not done' : 'Mark done'} onClick={(e) => { e.preventDefault(); if (!d) success(); p.toggleLesson(i) }}><Icon n="check" size={16} stroke={3} /></button><span className="grow" style={d ? { opacity: .65 } : undefined}><span className="tiny muted">#{i + 1} · {l[1]}</span><br />{l[0]}</span></span></summary>
              <div className="acc-body stack-s small"><div><b>Task:</b> {l[2]}</div><div><b>Source:</b> {l[3]}</div><div><b>Say it:</b> {l[4]}</div></div>
            </details>
          )
        })}
      </div>
    </div>
  )
}
