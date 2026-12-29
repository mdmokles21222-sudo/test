import { useAuth } from '../lib/auth'
import { usePlanner } from '../lib/planner'
import { Link } from '../lib/router'
import { useLeft } from '../lib/offer'
import { clampDay, dayNumber } from '../lib/plan'
import { computeStats } from '../lib/game'
import { Icon } from './Icon'
import { Trail } from './Trail'
import { Wave } from './Wave'

function ExamClock({ at }: { at: number }) {
  const t = useLeft(at)
  return <span className="exam-time">{([[t.d, 'd'], [t.h, 'h'], [t.m, 'm'], [t.s, 's']] as const).map(([v, l]) => <span key={l}><b>{v}</b>{l}</span>)}</span>
}

/** Top of the signed-in home page: who you are, three numbers and the time to the exam. */
export function HomeHero() {
  const { display, username } = useAuth(), { s } = usePlanner()
  const st = computeStats(s, clampDay(dayNumber(s.start)))
  const at = s.exam ? new Date(s.exam + 'T00:00:00').getTime() : 0
  return (
    <section className="hero-band home-hero" aria-label="Your plan">
      <div className="hh-top"><div><p>Hello,</p><h1>{display || username}</h1></div><Wave /></div>
      <div className="hh-stats">
        <div><b>{st.streak}</b><small>day streak</small></div>
        <div><b>{st.level}</b><small>level</small></div>
        <div><b>{s.target}</b><small>target band</small></div>
      </div>
      <Link to="/progress" className="sheet-exam">
        <Icon n="cog" size={16} />
        {at ? <><span>Exam in</span><ExamClock at={at} /></> : <span>Set your exam date to start the countdown</span>}
      </Link>
    </section>
  )
}

export function SkillDeck() {
  const { s } = usePlanner()
  const count = (n: number) => (n ? `${n} finished` : 'Not started yet')
  const SKILLS = [
    { to: '/speaking', n: 'mic', t: 'Speaking', sub: 'Talk with a voice partner' },
    { to: '/writing', n: 'pen', t: 'Writing', sub: count(s.writing?.length || 0) },
    { to: '/reading', n: 'book', t: 'Reading', sub: count(s.readings?.length || 0) },
    { to: '/listening', n: 'headphones', t: 'Listening', sub: count(s.listenings?.length || 0) },
  ]
  return (
    <nav className="skills" aria-label="Practice skills">
      {SKILLS.map((k) => <Link key={k.to} to={k.to} className={`skill tap ${k.t.toLowerCase()}`}><span className="skill-ico"><Icon n={k.n} size={22} /></span><span><b>{k.t}</b><small>{k.sub}</small></span></Link>)}
    </nav>
  )
}

export function TrailCard() {
  const { s } = usePlanner()
  const done = Object.values(s.days).filter(Boolean).length
  return (
    <section className="trail-card" aria-label="150-day plan">
      <div className="row between gap-s"><b>{done} of 150 days done</b><Link to="/roadmap" className="small bold" style={{ color: '#67e8f9' }}>Full roadmap</Link></div>
      <Trail done={(d) => !!s.days[d]} today={clampDay(dayNumber(s.start))} label={`${done} of 150 plan days completed`} />
    </section>
  )
}
