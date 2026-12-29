import { useState } from 'react'
import { usePlanner } from '../lib/planner'
import { useRouter, Link } from '../lib/router'
import { PHASE_NAME, WEEKS, SOURCES, weekOf, phaseOf, blocksFor, blockMinutes, dayNumber, dateOfDay, fmtDate, daysUntil, isReviewDay, clampDay } from '../lib/plan'
import { cheer } from '../lib/game'
import { Icon } from '../ui/Icon'
import { Ring, Btn, Celebrate, useCelebration } from '../ui/kit'
import { success } from '../lib/haptics'
import { TaskTimer } from '../ui/TaskTimer'
import { HomeHero, SkillDeck, TrailCard } from '../ui/DashHead'

export function Today() {
  const p = usePlanner(), { s } = p
  const { search, go } = useRouter()
  const cel = useCelebration()
  const real = dayNumber(s.start)
  const asked = Number(search.get('day'))
  const day = clampDay(asked >= 1 ? asked : real)
  const week = weekOf(day), phase = phaseOf(week), wk = WEEKS[week - 1]
  const blocks = blocksFor(day)
  const row = s.sess[day] || {}
  const done = blocks.filter((_, i) => row[i]).length
  const totalMin = blocks.reduce((t, b) => t + blockMinutes(b, s.mult), 0)
  const daysDone = Object.values(s.days).filter(Boolean).length
  const left = daysUntil(s.exam)
  const nav = (d: number) => go(d === clampDay(real) ? '/' : `/?day=${clampDay(d)}`)
  const dayDone = !!s.days[day]

  function onBlock(i: number) {
    const was = !!row[i]
    const r = p.toggleBlock(day, i)
    if (!was) { if (r.dayDone) { success(); cel.fire(`Day ${day} complete!`, cheer()) } }
  }
  function onDay() { const now = p.toggleDay(day); if (now) { success(); cel.fire(`Day ${day} complete!`, cheer()) } }

  return (
    <div className="stack screen-in">
      <HomeHero />
      {real < 1 && <div className="notice">Your start date is in the future ({fmtDate(new Date(s.start + 'T12:00:00'))}). You can change it in Progress &gt; Settings.</div>}
      {real > 150 && <div className="okmsg">All 150 days are done. Now do full mocks and revision until your exam. Use the arrows to review any day.</div>}

      <div className="home-grid">
      <div className="home-col">
      <div className="daypick">
        <Btn kind="ghost" size="sm" onClick={() => nav(day - 1)} disabled={day <= 1} aria-label="Previous day"><Icon n="left" size={18} /> Prev</Btn>
        <Btn kind="ghost" size="sm" onClick={() => go('/')} disabled={day === clampDay(real)}>Today</Btn>
        <Btn kind="ghost" size="sm" onClick={() => nav(day + 1)} disabled={day >= 150} aria-label="Next day">Next <Icon n="right" size={18} /></Btn>
      </div>

      <div className="card row gap-l">
        <Ring value={blocks.length ? done / blocks.length : 0} size={84} stroke={10} color="var(--accent)"><span style={{ fontSize: '1.15rem' }}>{done}/{blocks.length}</span></Ring>
        <div className="grow">
          <div className="tiny bold" style={{ color: 'var(--primary)' }}>Week {week} · {PHASE_NAME[phase]}</div>
          <div className="h1">Day {day}{isReviewDay(day) ? <span className="tag orange" style={{ marginLeft: 8, verticalAlign: 'middle' }}>{week >= 17 ? 'Mock day' : 'Review'}</span> : null}</div>
          <div className="small muted">{fmtDate(dateOfDay(s.start, day))} · about {Math.floor(totalMin / 60)}h {totalMin % 60 ? `${totalMin % 60}m` : ''}</div>
        </div>
      </div>

      <div className="stack-s timeline">
        {blocks.map((b, i) => (
          <div key={i} className={`tl-item ${row[i] ? 'done' : ''}`}>
          <div className={`block-card ${row[i] ? 'done' : ''}`} role="checkbox" aria-checked={!!row[i]} tabIndex={0} onClick={() => onBlock(i)} onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (e.preventDefault(), onBlock(i))}>
            <span className="tick"><Icon n="check" size={18} stroke={3} /></span>
            <div className="grow">
              <div className="row between gap-s"><span className="b-title bold">{b.k}</span><span className="tag">{blockMinutes(b, s.mult)} min</span></div>
              <p className="small muted" style={{ marginTop: 3 }}>{b.task}</p>
              {b.src.length > 0 && <div className="row wrap gap-s" style={{ marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
                {b.src.map((k) => SOURCES[k] && <a key={k} className="src" href={SOURCES[k].u} target="_blank" rel="noopener noreferrer"><Icon n="link" size={13} />{SOURCES[k].t.replace(/^YouTube: /, 'YT: ').slice(0, 26)}</a>)}
              </div>}
            </div>
          </div>
          {day === clampDay(real) && !row[i] && <TaskTimer id={`${day}-${i}`} minutes={blockMinutes(b, s.mult)} name={b.k} onDone={() => onBlock(i)} />}
          </div>
        ))}
      </div>

      <Btn kind={dayDone ? 'outline' : 'accent'} size="lg" block onClick={onDay}>{dayDone ? 'Completed. Tap to undo' : 'Mark whole day complete'}</Btn>

      </div>
      <div className="home-col">
      <div className="sec-title"><h2 className="h2">Practise a skill</h2></div>
      <SkillDeck />

      <div className="sec-title"><h2 className="h2">This week</h2></div>
      <div className="card soft"><div className="bold">{wk.t}</div><div className="small muted">{wk.g}</div></div>

      <div className="card">
        <div className="row between"><span className="h3">This week's checkpoints</span><span className="tag good">{wk.ck.filter((_, i) => s.wk[`w${week}-${i}`]).length}/{wk.ck.length}</span></div>
        <div className="stack-s" style={{ marginTop: 10 }}>
          {wk.ck.map((c, i) => {
            const key = `w${week}-${i}`
            return <label key={key} className="row gap tap" style={{ padding: '8px 4px', cursor: 'pointer' }}><input type="checkbox" checked={!!s.wk[key]} onChange={() => p.toggleWeekCheck(key)} style={{ width: 22, height: 22, accentColor: 'var(--accent)' }} /><span className="small">{c}</span></label>
          })}
        </div>
      </div>

      <TrailCard />

      <div className="grid2">
        <div className="stat"><b>{daysDone}/150</b><span>Days complete</span></div>
        <div className="stat"><b>{left === null ? '-' : left >= 0 ? left : 'Done'}</b><span>{left === null ? 'Set exam date in Progress' : 'Days until exam'}</span></div>
      </div>
      </div>
      </div>
      <p className="tiny muted center">Missed a day? Do not double up tomorrow. Just come back to your routine. Foundation lessons are on the <Link to="/lessons">Lessons</Link> page.</p>
      <Celebrate show={!!cel.c} title={cel.c?.title || ''} text={cel.c?.text || ''} onClose={cel.clear} />
    </div>
  )
}
