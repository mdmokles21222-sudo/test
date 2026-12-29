import { useMemo, useRef, useState } from 'react'
import { usePlanner } from '../lib/planner'
import { Link } from '../lib/router'
import { LESSONS, WEEKS, PHASE_DAYS, PHASE_NAME, dayNumber, clampDay, blocksFor, phaseOf, weekOf, bandRound, today, Phase } from '../lib/plan'
import { computeStats, badgesFor } from '../lib/game'
import { Ring, Btn, Sheet } from '../ui/kit'
import { Icon } from '../ui/Icon'
import { CloudBadge } from '../ui/Shell'
import { useToast } from '../lib/toast'
import { PageTitle } from '../ui/Shell'
import { MockChart } from '../ui/MockChart'

type Pt = { d: string; v: number; k: 'mock' | 'writing' }

export function Progress() {
  const p = usePlanner(), { s } = p
  const { toast } = useToast()
  const real = clampDay(dayNumber(s.start))
  const st = computeStats(s, real)
  const badges = useMemo(() => badgesFor(s, st), [s, st])
  const got = badges.filter((b) => b.got).length
  const [open, setOpen] = useState(false)
  const [m, setM] = useState({ L: '', R: '', W: '', S: '' })
  const file = useRef<HTMLInputElement>(null)

  const pts: Pt[] = [...s.mocks.map((x) => ({ d: x.d, v: x.o, k: 'mock' as const })), ...(s.writing || []).map((x) => ({ d: x.d, v: x.overall, k: 'writing' as const }))].sort((a, b) => a.d.localeCompare(b.d)).slice(-14)
  const last = pts[pts.length - 1], prev = pts[pts.length - 2]
  const msg = !last ? null : !prev ? `First result saved: band ${last.v}. This is your starting line, nothing to worry about.` : last.v > prev.v ? `You improved by ${(last.v - prev.v).toFixed(1)} band since last time. Great work!` : last.v === prev.v ? `Steady at band ${last.v}. Consistency builds results. Keep going!` : `Band ${last.v} this time. Scores move up and down, so look at the trend, not one result.`

  const doneByPhase = (ph: Phase) => { const [a, b] = PHASE_DAYS[ph]; let n = 0; for (let d = a; d <= b; d++) if (s.days[d]) n++; return { n, t: b - a + 1 } }
  const cur = real, curPhase = phaseOf(weekOf(cur))
  const dailyBlocks = s.sess[cur] || {}, dailyDone = Object.values(dailyBlocks).filter(Boolean).length

  function addMock(e: React.FormEvent) {
    e.preventDefault()
    const v = [m.L, m.R, m.W, m.S].map(Number)
    if (v.some((n) => !Number.isFinite(n) || n < 0 || n > 9)) return toast('Enter all four scores between 0 and 9', 'warn')
    const o = bandRound(v.reduce((a, b) => a + b, 0) / 4)
    p.addMock({ L: v[0], R: v[1], W: v[2], S: v[3] }, o); setM({ L: '', R: '', W: '', S: '' }); toast(`Mock saved. Overall band ${o}`, 'good')
  }
  function onImport(f?: File) {
    if (!f) return
    f.text().then((t) => (p.importJson(t) ? toast('Progress imported', 'good') : toast('That file could not be read', 'warn')))
  }

  return (
    <div className="stack screen-in">
      <PageTitle title="My progress" sub="Small steps, every day" right={<CloudBadge />} />

      <div className="card hero sky-card">
        <span className="sky-fx" aria-hidden="true" />
        <div className="row gap-l" style={{ position: 'relative', zIndex: 1 }}>
          <Ring value={st.levelXp / st.nextXp} size={88} stroke={9} color="#ffb070"><div><div className="tiny" style={{ opacity: .8 }}>LEVEL</div><div style={{ fontSize: '1.6rem' }}>{st.level}</div></div></Ring>
          <div className="grow">
            <div className="h2">{st.xp} XP</div>
            <div className="small muted">{st.nextXp - st.levelXp} XP to level {st.level + 1}</div>
            <div className="row gap-s" style={{ marginTop: 8 }}><span className="tag" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}><span className="flame">🔥</span> {st.streak} day streak</span><span className="tag" style={{ background: 'rgba(255,255,255,.18)', color: '#fff' }}>🏅 {got}/{badges.length}</span></div>
          </div>
        </div>
      </div>

      <Link to="/" className="card row gap tap" style={{ color: 'inherit' }}>
        <Ring value={Object.keys(dailyBlocks).length ? dailyDone / Math.max(1, blocksFor(cur).length) : 0} size={54} stroke={7} color="var(--accent)"><Icon n="today" size={20} /></Ring>
        <div className="grow"><div className="bold">Today's plan</div><div className="small muted">Day {cur} · {dailyDone} block{dailyDone === 1 ? '' : 's'} done. Tap to continue</div></div><Icon n="right" />
      </Link>

      {msg && <div className="okmsg">{msg}</div>}
      <div className="card stack-s"><div className="row between"><h2 className="h2">Mock test scores</h2><Link to="/mock" className="small">Take a mock</Link></div><MockChart pts={s.mocks.map((x) => ({ d: x.d, L: x.L, R: x.R, W: x.W, S: x.S, o: x.o }))} target={s.target} /></div>

      <div className="grid2">
        <div className="stat"><b>{st.daysDone}/150</b><span>Days complete</span></div>
        <div className="stat"><b>{s.lessons.length}/{LESSONS.length}</b><span>Lessons</span></div>
        <div className="stat"><b>{s.checkpoints.length}/{WEEKS.length}</b><span>Checkpoints</span></div>
        <div className="stat"><b>{s.vocab.length}</b><span>Words saved</span></div>
      </div>

      <div className="card">
        <h2 className="h2">Badges</h2>
        <div className="badge-grid" style={{ marginTop: 10 }}>
          {badges.map((b) => <div key={b.id} className={`badge ${b.got ? '' : 'lock'}`} title={b.hint}><span className="em">{b.icon}</span><div className="tiny bold" style={{ marginTop: 4 }}>{b.title}</div><div className="tiny muted">{b.got ? 'Earned' : b.hint}</div></div>)}
        </div>
      </div>

      <div className="card stack-s">
        <h2 className="h2">Phase progress</h2>
        {(['f', 'b', 'i'] as Phase[]).map((ph) => { const { n, t } = doneByPhase(ph); return (
          <div key={ph}><div className="row between small"><span className="bold">{PHASE_NAME[ph]}{ph === curPhase ? ' (now)' : ''}</span><span className="muted">{n}/{t}</span></div><div className="bar"><i style={{ width: `${(n / t) * 100}%` }} /></div></div>
        ) })}
      </div>

      <div className="card">
        <h2 className="h2">150-day map</h2><p className="tiny muted">Tap a day to open it. Blue Foundation, yellow Bridge, green IELTS.</p>
        <div className="day-grid" style={{ marginTop: 10 }}>
          {Array.from({ length: 150 }, (_, i) => i + 1).map((d) => <Link key={d} to={d === real ? '/' : `/?day=${d}`} className={`day-cell ${phaseOf(weekOf(d))} ${s.days[d] ? 'done' : ''} ${d === real ? 'now' : ''}`} aria-label={`Day ${d}${s.days[d] ? ' done' : ''}`}><span style={{ display: 'grid', placeItems: 'center', height: '100%' }}>{d}</span></Link>)}
        </div>
      </div>

      <div className="card stack-s">
        <h2 className="h2">Mock test scores</h2>
        <form onSubmit={addMock} className="stack-s">
          <div className="grid4">{(['L', 'R', 'W', 'S'] as const).map((k) => <div key={k}><label className="lbl" htmlFor={`m${k}`}>{{ L: 'Listening', R: 'Reading', W: 'Writing', S: 'Speaking' }[k]}</label><input id={`m${k}`} className="input" type="number" inputMode="decimal" min={0} max={9} step={0.5} value={m[k]} onChange={(e) => setM({ ...m, [k]: e.target.value })} placeholder="0-9" /></div>)}</div>
          <Btn type="submit" block>Log score</Btn>
          <p className="tiny muted">Writing and Speaking can be self-estimated, but a real person's feedback is more reliable. Full mocks start from Month 5.</p>
        </form>
        {s.mocks.length === 0 ? <p className="small muted center">No mocks logged yet.</p> : (
          <table className="tbl"><thead><tr><th>Date</th><th>L</th><th>R</th><th>W</th><th>S</th><th>Overall</th><th /></tr></thead><tbody>
            {s.mocks.map((x, i) => <tr key={i}><td>{x.d}</td><td>{x.L}</td><td>{x.R}</td><td>{x.W}</td><td>{x.S}</td><td><b>{x.o}</b></td><td><button className="icon-btn" aria-label="Delete mock" onClick={() => p.delMock(i)}><Icon n="trash" size={18} /></button></td></tr>)}
          </tbody></table>
        )}
        {s.mocks.length > 0 && <p className="small">{s.mocks[s.mocks.length - 1].o >= s.target ? `Latest overall ${s.mocks[s.mocks.length - 1].o}. Target ${s.target} reached. Keep the consistency!` : `Latest overall ${s.mocks[s.mocks.length - 1].o}, target ${s.target}: gap ${(s.target - s.mocks[s.mocks.length - 1].o).toFixed(1)}. Spend a little more time on your weakest module.`}</p>}
      </div>

      <Btn kind="outline" block onClick={() => setOpen(true)}><Icon n="more" size={18} /> Settings, backup and sync</Btn>
      <Sheet open={open} onClose={() => setOpen(false)} title="Settings">
        <div className="stack">
          <div><label className="lbl" htmlFor="sStart">Start date (Day 1)</label><input id="sStart" className="input" type="date" value={s.start} max={today()} onChange={(e) => e.target.value && p.update({ start: e.target.value })} /></div>
          <div><label className="lbl" htmlFor="sMult">Daily study time</label><select id="sMult" className="select" value={String(s.mult)} onChange={(e) => p.update({ mult: parseFloat(e.target.value) })}><option value="0.8">About 2 hours</option><option value="1">About 2.5 hours (recommended)</option><option value="1.2">About 3 hours</option></select></div>
          <div><label className="lbl" htmlFor="sTarget">Target band</label><select id="sTarget" className="select" value={String(s.target)} onChange={(e) => p.update({ target: parseFloat(e.target.value) })}>{[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9].map((b) => <option key={b} value={b}>{b}</option>)}</select></div>
          <div><label className="lbl" htmlFor="sExam">Exam date (optional)</label><input id="sExam" className="input" type="date" value={s.exam} onChange={(e) => p.update({ exam: e.target.value })} /></div>
          <div className="card soft"><div className="row between"><b className="small">Cloud sync</b><CloudBadge /></div><p className="tiny muted" style={{ marginTop: 4 }}>Every change is saved automatically after 2 seconds. Offline changes stay on this phone and are saved the next time you are online. Tap "Saved" above to save right now.</p></div>
          <div className="grid2"><Btn kind="outline" onClick={p.exportJson}>Download backup</Btn><Btn kind="outline" onClick={() => file.current?.click()}>Import backup</Btn></div>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { onImport(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      </Sheet>
    </div>
  )
}
