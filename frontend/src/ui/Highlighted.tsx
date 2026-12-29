export type WErr = { original: string; corrected: string; type: string; explanation: string; severity: 'mistake' | 'less_natural'; start: number; end: number; matched: boolean }

/** The student's own text with each located mistake underlined. Tapping one opens its explanation. */
export function Highlighted({ text, errors, onPick, active }: { text: string; errors: WErr[]; onPick: (i: number) => void; active: number }) {
  const idx = errors.map((e, i) => ({ e, i })).filter(({ e }) => e.matched && e.start >= 0 && e.end > e.start && e.end <= text.length).sort((a, b) => a.e.start - b.e.start)
  const out: JSX.Element[] = []
  let pos = 0
  for (const { e, i } of idx) {
    if (e.start < pos) continue // never draw overlapping marks
    if (e.start > pos) out.push(<span key={`t${pos}`}>{text.slice(pos, e.start)}</span>)
    out.push(<button type="button" key={`e${i}`} className={`hl ${e.severity === 'mistake' ? 'bad' : 'soft'} ${active === i ? 'on' : ''}`} onClick={() => onPick(i)} aria-label={`Mistake: ${e.original}. Tap for the fix.`}>{text.slice(e.start, e.end)}</button>)
    pos = e.end
  }
  if (pos < text.length) out.push(<span key="end">{text.slice(pos)}</span>)
  return <p className="hl-text">{out}</p>
}
