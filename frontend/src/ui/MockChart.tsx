import { useEffect, useState } from 'react'

export type MockPt = { d: string; L: number; R: number; W: number; S: number; o: number }
const SKILLS: { k: 'L' | 'R' | 'W' | 'S'; name: string; color: string }[] = [
  { k: 'L', name: 'Listening', color: '#2f6bff' }, { k: 'R', name: 'Reading', color: '#2fb457' },
  { k: 'W', name: 'Writing', color: '#ff7a1a' }, { k: 'S', name: 'Speaking', color: '#8a5cf6' },
]
const fmtDate = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) }

/** The one score graph: overall band of every full mock test plus the target. Tap a point to see its four skill scores. */
export function MockChart({ pts, target }: { pts: MockPt[]; target?: number }) {
  const [sel, setSel] = useState(pts.length - 1)
  useEffect(() => { setSel(pts.length - 1) }, [pts.length])
  if (!pts.length) return <p className="small muted center" style={{ padding: '18px 0' }}>Your mock score graph will appear here after your first full mock test.</p>
  const W = 320, H = 170, pl = 26, pr = 14, pt = 14, pb = 24
  const all = pts.map((p) => p.o).concat(target ? [target] : [])
  const lo = Math.max(0, Math.floor(Math.min(...all) - 0.5)), hi = Math.min(9, Math.ceil(Math.max(...all) + 0.5))
  const x = (i: number) => (pts.length === 1 ? W / 2 : pl + (i * (W - pl - pr)) / (pts.length - 1))
  const y = (v: number) => H - pb - ((v - lo) / (hi - lo || 1)) * (H - pt - pb)
  const ticks: number[] = []
  for (let v = lo; v <= hi; v += hi - lo > 5 ? 2 : 1) ticks.push(v)
  const cur = pts[Math.min(sel, pts.length - 1)], ci = Math.min(sel, pts.length - 1)
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.o).toFixed(1)}`).join(' ')
  const gap = target ? Math.round((target - cur.o) * 2) / 2 : 0
  return (
    <div className="stack-s">
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="group" aria-label={`Mock test overall band history. Latest ${pts[pts.length - 1].o}`}>
        {ticks.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeWidth="1" /><text x={pl - 6} y={y(v) + 3} textAnchor="end" fontSize="9" fill="var(--muted)">{v}</text></g>)}
        {target ? <><line x1={pl} x2={W - pr} y1={y(target)} y2={y(target)} stroke="var(--accent)" strokeDasharray="4 4" /><text x={W - pr} y={y(target) - 4} textAnchor="end" fontSize="9" fill="var(--accent)" fontWeight="700">target {target}</text></> : null}
        {pts.length > 1 && <path d={path} fill="none" stroke="var(--primary-2)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />}
        {pts.map((p, i) => (
          <g key={i} className="mc-pt" tabIndex={0} role="button" aria-label={`Mock on ${fmtDate(p.d)}: overall ${p.o}. Show skill scores`} onClick={() => setSel(i)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSel(i)}>
            <circle cx={x(i)} cy={y(p.o)} r="16" fill="transparent" />
            <circle cx={x(i)} cy={y(p.o)} r={i === ci ? 7 : 5} fill={i === ci ? 'var(--accent)' : 'var(--primary-2)'} stroke="var(--card)" strokeWidth="2" />
            <text x={x(i)} y={y(p.o) - 11} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="var(--fg)">{p.o}</text>
          </g>
        ))}
        {pts.map((p, i) => <text key={i} x={x(i)} y={H - 7} textAnchor="middle" fontSize="8.5" fill={i === ci ? 'var(--fg)' : 'var(--muted)'}>{fmtDate(p.d)}</text>)}
      </svg>
      <div className="mc-detail" aria-live="polite">
        <div className="row between"><div><div className="tiny muted bold">{fmtDate(cur.d).toUpperCase()}</div><div className="h3" style={{ margin: 0 }}>Overall band {cur.o}</div></div>
          {target ? <span className="tag">{gap > 0 ? `${gap} to target` : 'Target reached'}</span> : null}</div>
        <div className="mc-skills">{SKILLS.map((s) => <div key={s.k} className="mc-skill"><span className="tiny muted">{s.name}</span><b style={{ color: s.color }}>{cur[s.k]}</b><div className="bar"><i style={{ width: `${(cur[s.k] / 9) * 100}%`, background: s.color }} /></div></div>)}</div>
      </div>
      <p className="tiny muted center">Tap a dot to see that test's Listening, Reading, Writing and Speaking scores.</p>
    </div>
  )
}
