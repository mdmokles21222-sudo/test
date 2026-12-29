import { Wave } from './Wave'

/** The coloured header of a practice screen. */
export function SkillHero({ kind, title, sub, chips }: { kind: 'speaking' | 'writing' | 'reading' | 'listening' | 'mock'; title: string; sub: string; chips?: string[] }) {
  return (
    <header className={`hero-band ${kind}`}>
      <Wave />
      <h1>{title}</h1>
      <p>{sub}</p>
      {!!chips?.length && <div className="chips-h">{chips.map((c) => <span key={c}>{c}</span>)}</div>}
    </header>
  )
}
