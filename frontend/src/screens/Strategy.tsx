import { DECISIONS } from '../lib/plan'
import { PageTitle } from '../ui/Shell'

export function Strategy() {
  return (
    <div className="stack screen-in">
      <PageTitle title="Study strategy" sub="The principles behind this plan, the choices it makes, and where it is honest about its limits." back="/more" />
      <div className="card"><h2 className="h2">Core principles</h2><ul className="small muted" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
        <li>Basic English first (grammar, vocab, listening). Do not start IELTS directly.</li><li>First 3 months foundation and bridge, last 2 months IELTS format and mocks.</li>
        <li>BBC, British Council, IELTS Liz, IELTS Advantage: official and free resources.</li><li>2-3 hours daily. Consistency matters more than intensity.</li><li>Record your speaking, learn new words daily, take timed mock tests.</li></ul></div>
      <div className="card"><h2 className="h2">Key decisions in this plan</h2><table className="tbl"><thead><tr><th>Topic</th><th>Decision</th></tr></thead><tbody>{DECISIONS.map(([a, b]) => <tr key={a}><td className="bold" style={{ whiteSpace: 'nowrap' }}>{a}</td><td className="small">{b}</td></tr>)}</tbody></table></div>
      <div className="card"><h2 className="h2">This plan's honest weaknesses</h2><ul className="small muted" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
        <li><b style={{ color: 'var(--fg)' }}>Without Writing/Speaking feedback, your band will stall.</b> Free resources cannot grade you; you need a teacher, friend, or paid tutor.</li>
        <li>5 months is tight for a beginner. If you miss a week, shift the schedule. Do not rush.</li><li>Watching videos feels like learning. Without writing and speaking practice, nothing sticks.</li>
        <li>Book your exam date at the start of Month 4, or urgency never arrives.</li><li>Resource links can change. If one breaks, search the resource name directly.</li></ul></div>
      <div className="grid2">
        <div className="card" style={{ background: 'var(--good-soft)' }}><h3 className="h3">What to follow</h3><ul className="small" style={{ paddingLeft: 18 }}><li>Start with Basic English (Grammar + Vocab + Listening)</li><li>Do not jump into IELTS directly</li><li>Daily 2.5-3 hours + consistency</li><li>Free resources: BBC, British Council, IELTS Liz</li></ul></div>
        <div className="card" style={{ background: 'var(--warn-soft)' }}><h3 className="h3">Best combination</h3><ul className="small" style={{ paddingLeft: 18 }}><li>Months 1-2: pure foundation</li><li>Month 3: IELTS introduction + skill practice</li><li>Daily: Grammar 40m + Listening 40m + Vocab 25m + Speaking/Writing 40m</li><li>Realistic target (5 months): Band 5.5-6.5</li></ul></div>
      </div>
      <p className="tiny muted center">Day 90 goal is not a high IELTS score. It is understanding simple English, speaking and writing about yourself, and having a foundation to start all four IELTS modules.</p>
    </div>
  )
}
