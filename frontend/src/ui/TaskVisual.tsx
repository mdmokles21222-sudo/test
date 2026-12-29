/**
 * Draws the visual of an IELTS Writing Task 1 question from the data the server checked (bar, line, mixed, pie, table,
 * process, map). Plain SVG/HTML, no chart library, no image. The same numbers also make the written description, so the
 * picture and the text always agree.
 */
export type Visual = {
  kind: 'bar' | 'line' | 'pie' | 'table' | 'mixed' | 'process' | 'map'
  title: string; unit: string; labels: string[]
  series: { name: string; values: number[]; style?: string }[]
  places: { name: string; row: number; col: number; before: boolean; after: boolean }[]
}
const COLORS = ['#4f7cff', '#ff8a4c', '#2fb67c', '#a45cff', '#e6a700']
const nf = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10))
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

function niceMax(m: number) {
  if (m <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(m))), f = m / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}
const Legend = ({ items }: { items: { name: string; color: string; dash?: boolean }[] }) => (
  <ul className="tv-legend">{items.map((i) => <li key={i.name}><i style={{ background: i.color }} />{i.name}</li>)}</ul>
)

function Axes({ v }: { v: Visual }) {
  const W = 360, H = 228, L = 40, R = 10, T = 26, B = 44, iw = W - L - R, ih = H - T - B
  const max = niceMax(Math.max(...v.series.flatMap((s) => s.values), 0)), ticks = [0, 1, 2, 3, 4].map((i) => (max * i) / 4)
  const n = v.labels.length, band = iw / n
  const y = (x: number) => T + ih - (x / max) * ih
  const bars = v.series.map((s, i) => ({ s, i })).filter(({ s }) => v.kind === 'bar' || (v.kind === 'mixed' && s.style !== 'line'))
  const lines = v.series.map((s, i) => ({ s, i })).filter(({ s }) => v.kind === 'line' || (v.kind === 'mixed' && s.style === 'line'))
  const bw = Math.min(26, (band * 0.76) / Math.max(1, bars.length))
  const cx = (k: number) => L + band * k + band / 2
  const dense = n > 6
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="tv-svg" role="presentation">
      {ticks.map((t) => <g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="tv-grid" /><text x={L - 5} y={y(t) + 3} textAnchor="end" className="tv-tick">{nf(t)}</text></g>)}
      {bars.map(({ s, i }, bi) => s.values.map((val, k) => <rect key={`${i}-${k}`} x={cx(k) - (bars.length * bw) / 2 + bi * bw} y={y(val)} width={bw - 1.5} height={Math.max(0, T + ih - y(val))} rx="2" fill={COLORS[i % 5]} />))}
      {lines.map(({ s, i }) => <g key={i}><polyline fill="none" stroke={COLORS[i % 5]} strokeWidth="2.4" strokeLinejoin="round" points={s.values.map((val, k) => `${cx(k)},${y(val)}`).join(' ')} />{s.values.map((val, k) => <circle key={k} cx={cx(k)} cy={y(val)} r="3" fill={COLORS[i % 5]} />)}</g>)}
      {v.labels.map((l, k) => <text key={k} x={cx(k)} y={H - B + 14} textAnchor={dense ? 'end' : 'middle'} className="tv-tick" transform={dense ? `rotate(-35 ${cx(k)} ${H - B + 14})` : undefined}>{clip(l, dense ? 10 : 12)}</text>)}
      <line x1={L} x2={L} y1={T} y2={T + ih} className="tv-axis" /><line x1={L} x2={W - R} y1={T + ih} y2={T + ih} className="tv-axis" />
      {v.unit && <text x={4} y={11} className="tv-unit">{clip(v.unit, 26)}</text>}
    </svg>
  )
}

function Pie({ v }: { v: Visual }) {
  const vals = v.series[0].values, total = vals.reduce((a, b) => a + b, 0) || 1, r = 78, c = 90
  let a0 = -Math.PI / 2
  const pct = /%/.test(v.unit)
  return (
    <div className="tv-pie">
      <svg viewBox="0 0 180 180" className="tv-svg tv-pie-svg" role="presentation">
        {vals.map((x, i) => {
          const a1 = a0 + (x / total) * Math.PI * 2, big = a1 - a0 > Math.PI ? 1 : 0
          const d = vals.length === 1 ? `M ${c - r} ${c} a ${r} ${r} 0 1 0 ${2 * r} 0 a ${r} ${r} 0 1 0 ${-2 * r} 0` : `M ${c} ${c} L ${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A ${r} ${r} 0 ${big} 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)} Z`
          const mid = (a0 + a1) / 2; a0 = a1
          return <g key={i}><path d={d} fill={COLORS[i % 5]} stroke="var(--card)" strokeWidth="1.5" />{x / total > 0.06 && <text x={c + r * 0.62 * Math.cos(mid)} y={c + r * 0.62 * Math.sin(mid) + 3} textAnchor="middle" className="tv-slice">{nf(x)}{pct ? '%' : ''}</text>}</g>
        })}
      </svg>
      <Legend items={v.labels.map((l, i) => ({ name: `${l} (${nf(vals[i])}${pct ? '%' : ''})`, color: COLORS[i % 5] }))} />
    </div>
  )
}

function Table({ v }: { v: Visual }) {
  return (
    <div className="tv-scroll"><table className="tv-table">
      <thead><tr><th />{v.labels.map((l) => <th key={l}>{l}</th>)}</tr></thead>
      <tbody>{v.series.map((s) => <tr key={s.name}><th scope="row">{s.name}</th>{s.values.map((x, i) => <td key={i}>{nf(x)}</td>)}</tr>)}</tbody>
    </table>{v.unit && <div className="tiny muted">Figures in {v.unit}</div>}</div>
  )
}

function Process({ v }: { v: Visual }) {
  return <ol className="tv-flow">{v.labels.map((l, i) => <li key={i}><span className="tv-n">{i + 1}</span><span>{l}</span></li>)}</ol>
}

function MapPair({ v }: { v: Visual }) {
  const cell = 32, size = cell * 5
  const num = (name: string) => v.places.findIndex((p) => p.name === name) + 1
  const panel = (key: 'before' | 'after', label: string) => (
    <figure className="tv-map" key={key}>
      <svg viewBox={`0 0 ${size} ${size}`} className="tv-svg" role="presentation">
        <rect width={size} height={size} rx="8" className="tv-land" />
        {[1, 2, 3, 4].map((i) => <g key={i}><line x1={i * cell} x2={i * cell} y1="0" y2={size} className="tv-grid" /><line y1={i * cell} y2={i * cell} x1="0" x2={size} className="tv-grid" /></g>)}
        {v.places.filter((p) => p[key]).map((p) => { const changed = p.before !== p.after; return <g key={p.name}><circle cx={p.col * cell + cell / 2} cy={p.row * cell + cell / 2} r="12" fill={changed ? '#ff8a4c' : '#4f7cff'} /><text x={p.col * cell + cell / 2} y={p.row * cell + cell / 2 + 4} textAnchor="middle" className="tv-slice">{num(p.name)}</text></g> })}
      </svg>
      <figcaption className="small bold">{label}</figcaption>
    </figure>
  )
  return (
    <div className="stack-s">
      <div className="tv-maps">{panel('before', v.labels[0])}{panel('after', v.labels[1])}</div>
      <ul className="tv-key">{v.places.map((p, i) => <li key={p.name}><b>{i + 1}</b> {p.name}</li>)}</ul>
      <div className="tiny muted">Orange marks a feature that appears or disappears; blue marks one that stays.</div>
    </div>
  )
}

export function TaskVisual({ v }: { v: Visual }) {
  const legend = v.series.length > 1 && (v.kind === 'bar' || v.kind === 'line' || v.kind === 'mixed')
  return (
    <figure className="card stack-s tv" aria-label={v.title || 'Data for this question'}>
      {v.title && <figcaption className="small bold">{v.title}</figcaption>}
      {(v.kind === 'bar' || v.kind === 'line' || v.kind === 'mixed') && <Axes v={v} />}
      {v.kind === 'pie' && <Pie v={v} />}
      {v.kind === 'table' && <Table v={v} />}
      {v.kind === 'process' && <Process v={v} />}
      {v.kind === 'map' && <MapPair v={v} />}
      {legend && <Legend items={v.series.map((s, i) => ({ name: v.kind === 'mixed' ? `${s.name} (${s.style === 'line' ? 'line' : 'bars'})` : s.name, color: COLORS[i % 5] }))} />}
    </figure>
  )
}
