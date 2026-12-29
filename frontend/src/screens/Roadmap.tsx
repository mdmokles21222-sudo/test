import { usePlanner } from '../lib/planner'
import { Link } from '../lib/router'
import { MONTHS, WEEKS, PHASE_NAME } from '../lib/plan'
import { PageTitle } from '../ui/Shell'

export function Roadmap() {
  const { s, toggleCheckpoint, toggleWeekCheck } = usePlanner()
  return (
    <div className="stack screen-in">
      <PageTitle title="5-month plan" sub="Each week: 6 study days + 1 review day (week 17+ review day = full mock)" back="/more" />
      <div className="card soft small">Realistic goal: with steady work, Band 5.5-6.5 after 5 months is possible. Try to get feedback on Writing and Speaking from a real person. Tick a checkpoint only when you truly reached it. "Go" jumps to that week's Day 1.</div>
      {MONTHS.map((m) => (
        <div key={m.t} className="stack-s">
          <div className="row between"><h2 className="h2">{m.t}</h2><span className="tag">{PHASE_NAME[m.ph]}</span></div>
          {Array.from({ length: m.w[1] - m.w[0] + 1 }, (_, k) => m.w[0] + k).map((w) => {
            const wk = WEEKS[w - 1], dn = wk.ck.filter((_, i) => s.wk[`w${w}-${i}`]).length
            return (
              <details key={w} className="acc">
                <summary><span>Week {w}: {wk.t}</span><span className={`tag ${dn === wk.ck.length ? 'good' : ''}`}>{dn}/{wk.ck.length}</span></summary>
                <div className="acc-body stack-s">
                  <div className="small"><b>Goal:</b> {wk.g}</div>
                  <div className="small"><b>Grammar:</b> {wk.gr}</div><div className="small"><b>Vocab:</b> {wk.vo}</div>
                  <div className="small"><b>Speaking:</b> {wk.sp}</div><div className="small"><b>Writing:</b> {wk.wr}</div>
                  {wk.ck.map((c, i) => <label key={i} className="row gap" style={{ padding: '6px 0' }}><input type="checkbox" checked={!!s.wk[`w${w}-${i}`]} onChange={() => toggleWeekCheck(`w${w}-${i}`)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} /><span className="small">{c}</span></label>)}
                  <div className="row between"><label className="row gap small"><input type="checkbox" checked={s.checkpoints.includes(w)} onChange={() => toggleCheckpoint(w)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} /> Week checkpoint passed</label><Link to={`/?day=${(w - 1) * 7 + 1}`} className="btn sm outline">Go to Day {(w - 1) * 7 + 1}</Link></div>
                </div>
              </details>
            )
          })}
        </div>
      ))}
    </div>
  )
}
