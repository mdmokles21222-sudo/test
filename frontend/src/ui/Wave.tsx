const H = [40, 70, 100, 60, 85, 45, 75]
/** The sound wave from the logo. Decoration only. */
export function Wave({ n = 7 }: { n?: number }) {
  return <div className="wave" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ height: `${H[i % H.length]}%`, animationDelay: `${(i % 7) * -0.19}s` }} />)}</div>
}
