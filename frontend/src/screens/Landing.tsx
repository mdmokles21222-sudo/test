import { useEffect, useMemo, useRef, useState } from 'react'
import { get } from '../lib/api'
import { useAuth } from '../lib/auth'
import { Link } from '../lib/router'
import { useTheme } from '../lib/theme'
import { discounted, HomeData, takeOffer, useOffer } from '../lib/offer'
import { blocksFor, blockMinutes, LESSONS, MONTHS, PHASE_NAME, RESOURCES, WEEKS, WORDS } from '../lib/plan'
import { Icon } from '../ui/Icon'
import { OfferBar } from '../ui/OfferBar'
import { BannerPopup } from '../ui/BannerPopup'
import { ContactLinks } from '../ui/ContactLinks'
import { Character } from '../ui/Character'
import { Trail } from '../ui/Trail'
import { Wave } from '../ui/Wave'
import { TryIt } from '../ui/TryIt'
import { Orbit, Skill, Sky, SlideRail, Typed, useStage } from '../ui/Stage'

// Every number and list on this page comes from the app's own plan data, so it cannot drift from what students get.
const DAY_ONE = blocksFor(1)
const WORDS_UP = ['better', 'braver', 'clearer', 'faster']
/** A small, clearly labelled example of each skill. */
function Studio() {
  const [t, setT] = useState<Skill>('Speaking')
  return (
    <div className="studio">
      <Orbit value={t} onPick={setT} />
      <div className="studio-body" key={t}>
        {t === 'Speaking' && <><div className="row gap-s"><Character id="friendly_female" head size={72} label="Dania" /><Wave /></div><p className="bubble">Hi, I am Dania. Shall we practise your introduction?</p><p className="bubble me">Yes. My name is Rafi and I am a student.</p></>}
        {t === 'Writing' && <><p className="bubble">You write: <s>He go to school every day.</s></p><p className="bubble me">He goes to school every day.</p><p className="small muted">With he, she or it, the verb takes -s. You also get an estimated band.</p></>}
        {t === 'Reading' && <><p className="small muted">A moving highlight guides your eyes.</p><p style={{ fontSize: '1.15rem', lineHeight: 1.9 }}>Small daily habits <span style={{ background: 'var(--amber)', color: '#241600', borderRadius: 6, padding: '0 4px' }}>build</span> lasting skill. Read a little, then answer questions.</p><p className="small muted">Fast, normal or slow. Tap any word for its meaning.</p></>}
        {t === 'Listening' && <><div className="row gap"><span className="play" aria-hidden="true" style={{ display: 'grid', placeItems: 'center' }}><Icon n="play" /></span><Wave n={14} /></div><p className="bubble">Listen first. The script appears after you answer.</p><p className="small muted">Four levels, from easy to very hard.</p></>}
        <p className="tiny muted">Example screen</p>
      </div>
    </div>
  )
}

export function Landing() {
  const { brand } = useAuth(), { dark, toggle } = useTheme(), offer = useOffer()
  const [data, setData] = useState<HomeData | null>(null)
  const [month, setMonth] = useState(0), [mult, setMult] = useState(1)
  useEffect(() => { get<HomeData>('/api/public/home').then((j) => { takeOffer(j); setData(j) }).catch(() => undefined) }, [])
  const bill = data?.billing, live = offer?.showHome ? offer : null
  const join = brand.signup ? '/signup' : '/login'
  const start = bill?.trialDays ? `Start your ${bill.trialDays}-day free trial` : brand.signup ? 'Start day one' : 'Log in to study'
  const jump = (id: string) => () => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  const m = MONTHS[month]
  const page = useRef<HTMLDivElement>(null), priced = !!bill?.plans.length
  const parts = useMemo(() => ([['top', 'Start'], ['try', 'Try free'], ['practice', 'Skills'], ['roadmap', 'Roadmap'], ['dania', 'Dania'], ...(priced ? [['pricing', 'Price']] : []), ['faq', 'Questions']] as [string, string][]), [priced])
  useStage(page, priced)
  // the phone's bottom button appears once the first one has scrolled away
  const [past, setPast] = useState(false)
  useEffect(() => { const on = () => setPast(window.scrollY > 520); on(); window.addEventListener('scroll', on, { passive: true }); return () => window.removeEventListener('scroll', on) }, [])

  return (
    <div className="land" ref={page}>
      <SlideRail parts={parts} />
      <header className="land-top">
        {live && <OfferBar key={live.updated} offer={live} />}
        <div className="land-nav"><div className="wrap-l row gap">
          <Link to="/" className="row gap-s land-brand"><img className="logo" src={`/brand/logo.png?v=${brand.logoV}`} alt="" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} /><span>{brand.name}</span></Link>
          <nav className="land-links" aria-label="Sections"><button onClick={jump('try')}>Try free</button><button onClick={jump('practice')}>Practice</button><button onClick={jump('roadmap')}>Roadmap</button><button onClick={jump('dania')}>Dania</button>{bill && <button onClick={jump('pricing')}>Free and Premium</button>}<button onClick={jump('faq')}>FAQ</button></nav>
          <div className="grow" />
          <button className="icon-btn" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}><Icon n={dark ? 'sun' : 'moon'} /></button>
          <Link to="/login" className="land-login">Log in</Link>
          {brand.signup && <Link to="/signup" className="btn primary sm">Sign up</Link>}
        </div></div>
      </header>

      <main>
        <section id="top" className="hero-x"><Sky /><div className="wrap-l">
          <div>
            {!!bill?.trialDays && <span className="free-pill"><Icon n="star" size={16} /> {bill.trialDays} days free, all features</span>}
            <h1>Say it out loud. Get <Typed words={WORDS_UP} /> every day.</h1>
            <p className="lead">{brand.name} is IELTS practice that talks back: a five-month plan, short daily tasks, and feedback on your speaking and writing.</p>
            <div className="row wrap gap"><Link to={join} className="btn accent lg">{start}</Link><button className="btn outline lg" onClick={jump('try')}>Try without an account</button></div>
          </div>
          <Studio />
        </div></section>

        <section id="try" className="wrap-l sec try-sec">
          <div>
            <h2>Try it before you sign up</h2>
            <p className="sec-sub">Check your grammar, test your reading speed or learn a few words. No account, and nothing is saved.</p>
          </div>
          <TryIt join={join} />
        </section>

        <section id="practice" className="wrap-l sec">
          <h2>Four skills and a full mock test</h2>
          <p className="sec-sub">Practise the part you avoid. Nobody is watching, so mistakes cost nothing.</p>
          <div className="bento">
            <article className="wide dark"><Icon n="mic" size={28} /><h3>Speaking</h3><p>Hold a live voice conversation and get answered. Pick one of five partners, each with a different voice.</p></article>
            <article className="wide"><Icon n="pen" size={28} /><h3>Writing</h3><p>Write Task 1 or Task 2 and see an estimated band, your mistakes explained and an improved version. Exam mode keyboard included.</p></article>
            <article><Icon n="book" size={26} /><h3>Reading</h3><p>A paced reader, tap-for-meaning and questions.</p></article>
            <article><Icon n="headphones" size={26} /><h3>Listening</h3><p>Practice audio at four levels, with the script afterwards.</p></article>
            <article className="wide warm"><Icon n="target" size={28} /><h3>Mock test</h3><p>All four parts with an estimated overall band, when your teacher has published one.</p></article>
            {([['today', 'Daily plan', 'Timed tasks for each day. Tick them off.'],
              ['note', 'Words and journal', `A ${WORDS.length}-word starter list, Bangla and English search, your own notes.`],
              ['book', 'Lessons and strategy', `${LESSONS.length} foundation lessons and ${RESOURCES.length} picked resources.`],
              ['chart', 'Progress', 'Streaks, levels, badges and your score graph.']] as const).map(([ic, t, d]) => <article key={t}><Icon n={ic} size={26} /><h3>{t}</h3><p>{d}</p></article>)}
          </div>
        </section>

        <section id="roadmap" className="wrap-l sec">
          <h2>Your next five months</h2>
          <p className="sec-sub">{WEEKS.length} weeks, 150 days. Start from simple sentences and finish with full mock tests.</p>
          <div className="months" role="tablist">{MONTHS.map((x, i) => <button key={x.t} role="tab" aria-selected={month === i} className={month === i ? 'on' : ''} onClick={() => setMonth(i)}>Month {i + 1}</button>)}</div>
          <div className="road-card"><Trail done={(d) => d > (m.w[0] - 1) * 7 && d <= (month === MONTHS.length - 1 ? 150 : m.w[1] * 7)} label={`${m.t}, highlighted in the 150-day plan`} /></div>
          <div className="month-panel" role="tabpanel">
            <h3>{m.t.replace(/^Month \d - /, '')} <span className="tag">{PHASE_NAME[m.ph]}</span></h3>
            <ol start={m.w[0]}>{WEEKS.slice(m.w[0] - 1, m.w[1]).map((w, i) => <li key={w.t}><span>Week {m.w[0] + i}</span><b>{w.t}</b><small>{w.g}</small></li>)}</ol>
          </div>
          <div className="card stack-s day-plan" style={{ marginTop: 12 }}>
            <b>How much time do you have each day?</b>
            <div className="row wrap gap-s">{([[0.8, 'Less time'], [1, 'Regular'], [1.2, 'More time']] as const).map(([v, l]) => <button key={l} type="button" className={`chip ${mult === v ? 'on' : ''}`} aria-pressed={mult === v} onClick={() => setMult(v)}>{l}</button>)}</div>
            <p className="small muted">Day one would take about <b data-testid="daymin">{DAY_ONE.reduce((t, x) => t + blockMinutes(x, mult), 0)} minutes</b>:</p>
            <ul className="day-list">{DAY_ONE.map((x) => <li key={x.k}><span>{x.k}</span><em>{blockMinutes(x, mult)} min</em></li>)}</ul>
          </div>
        </section>

        <section id="dania" className="wrap-l sec"><div className="dania">
          <Character id="friendly_female" size={220} mood="listen" label="Dania" />
          <div>
            <h2>Meet Dania, your AI speaking partner</h2>
            <p>Dania is friendly, patient and always free to talk. Ask her to practise an introduction, a cue card or small talk. Tap her and she says hello.</p>
            <p className="small">Dania is an AI, so she can make mistakes.</p>
            <Link to={join} className="btn accent">Practise with Dania</Link>
          </div>
        </div></section>

        {bill && bill.plans.length > 0 && <section id="pricing" className="wrap-l sec">
          <h2>Free and Premium</h2>
          <p className="sec-sub">{bill.trialDays ? `Free: every feature for ${bill.trialDays} days after you register. Premium: keeps your access after that.` : 'Premium gives you access to the study features.'}</p>
          <div className="price-list">
            {!!bill.trialDays && <div className="price-row free"><div><h3>Free trial</h3><p>{bill.trialDays} days, all features</p></div><div className="price-now">0 <small>{bill.currency}</small></div><Link to={join} className="btn accent sm">Start free</Link></div>}
            {bill.plans.map((p) => { const pct = live?.percent || 0; return (
              <div key={p.id} className="price-row">
                <div><h3>{p.name} {!!pct && <span className="off-badge">{pct}% off</span>}</h3><p>{p.days} days of Premium{pct ? ` with coupon ${live!.code}` : ''}</p></div>
                <div className="price-now">{!!pct && <s>{p.price}</s>} {pct ? discounted(p.price, pct) : p.price} <small>{bill.currency}</small></div>
                <Link to={join} className="btn primary sm">Choose</Link>
              </div>) })}
          </div>
        </section>}

        <section id="faq" className="wrap-l sec faq">
          <h2>Questions</h2>
          <details open><summary>Is this the official IELTS test?</summary><p>No. This is independent practice. Band scores here are estimates, not official results, and no score is guaranteed.</p></details>
          <details><summary>I am a beginner. Can I join?</summary><p>Yes. The first month starts with simple sentences.</p></details>
          <details><summary>Can I use it on my phone?</summary><p>Yes. It runs in your browser, and you can add it to your home screen.</p></details>
          {bill && <details><summary>How do I pay?</summary><p>Sign in, choose a plan, send the money with one of the listed methods and submit the Transaction ID. Access starts after approval.</p></details>}
          <details><summary>How do I keep my account safe?</summary><p>Use a password you use nowhere else, never share it, and check the web address before you log in.</p></details>
          {brand.maxDevices === 1 && <details><summary>Can two devices share one account?</summary><p>No. Signing in on a new device signs out the old one.</p></details>}
        </section>

        <div className="wrap-l"><section className="cta-x">
          <Wave n={11} />
          <h2>Day one takes about an evening. <mark>Begin it.</mark></h2>
          <Link to={join} className="btn accent lg">{start}</Link>
          <ContactLinks whatsapp={brand.contact.whatsapp} facebook={brand.contact.facebook} message={`Hello ${brand.name}! I have a question.`} />
        </section></div>
      </main>
      <footer className="land-foot"><div className="wrap-l">
        <b>{brand.name}</b>
        <nav aria-label="Footer"><button onClick={jump('roadmap')}>Roadmap</button><button onClick={jump('faq')}>FAQ</button><Link to="/login">Log in</Link>{brand.signup && <Link to="/signup">Sign up</Link>}</nav>
        <p>Independent IELTS practice. Not affiliated with or endorsed by the owners of IELTS.</p>
      </div></footer>
      <Link to={join} className={`btn accent lg sticky-cta ${past ? 'show' : ''}`}>{start}</Link>
      {data && <BannerPopup list={data.banners} />}
    </div>
  )
}
