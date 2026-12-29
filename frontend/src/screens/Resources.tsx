import { useMemo, useState } from 'react'
import { RESOURCES, APPS } from '../lib/plan'
import { PageTitle } from '../ui/Shell'
import { Icon } from '../ui/Icon'
import { Empty } from '../ui/kit'

const TAGS = ['all', ...Array.from(new Set(RESOURCES.flatMap((r) => r.tags)))]
export function Resources() {
  const [q, setQ] = useState(''), [tag, setTag] = useState('all')
  const list = useMemo(() => RESOURCES.filter((r) => (tag === 'all' || r.tags.includes(tag)) && (!q.trim() || `${r.n} ${r.d} ${r.tags.join(' ')}`.toLowerCase().includes(q.trim().toLowerCase()))), [q, tag])
  return (
    <div className="stack screen-in">
      <PageTitle title="Free resources" sub="Official and trusted. Links open in a new tab." back="/more" />
      <div className="row" style={{ position: 'relative' }}><span style={{ position: 'absolute', left: 14, color: 'var(--muted)' }}><Icon n="search" size={18} /></span><input className="input" style={{ paddingLeft: 42 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search resources" aria-label="Search resources" /></div>
      <div className="scroll-x">{TAGS.map((t) => <button key={t} className={`chip ${tag === t ? 'on' : ''}`} onClick={() => setTag(t)}>{t}</button>)}</div>
      {list.length === 0 && <Empty icon="🔎" title="Nothing found" />}
      <div className="stack-s">{list.map((r) => (
        <div key={r.n} className="card"><a href={r.u} target="_blank" rel="noopener noreferrer" className="h3">{r.n} ↗</a><p className="small muted" style={{ marginTop: 4 }}>{r.d}</p><div className="row wrap gap-s" style={{ marginTop: 8 }}><span className="tag good">{r.type}</span>{r.tags.map((t) => <span key={t} className="tag">{t}</span>)}</div></div>
      ))}</div>
      <div className="card soft"><h3 className="h3">Daily app suggestions</h3><div className="row wrap gap-s" style={{ marginTop: 8 }}>{APPS.map((a) => <span key={a} className="tag">{a}</span>)}</div><p className="tiny muted" style={{ marginTop: 8 }}>Links can change. If one does not open, search the exact resource name on the site.</p></div>
    </div>
  )
}
