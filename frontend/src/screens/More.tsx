import { FormEvent, useEffect, useState } from 'react'
import { InstallApp } from '../ui/InstallApp'
import { Link } from '../lib/router'
import { useAuth } from '../lib/auth'
import { useBilling } from '../lib/billing'
import { FULL_ACCESS_TITLE, FULL_ACCESS_TEXT } from './Subscribe'
import { usePlanner } from '../lib/planner'
import { post } from '../lib/api'
import { PageTitle, CloudBadge } from '../ui/Shell'
import { Btn } from '../ui/kit'
import { PasswordMeter } from '../ui/PasswordMeter'
import { Icon } from '../ui/Icon'
import { useToast } from '../lib/toast'
import { useTheme } from '../lib/theme'
import { playChime, soundOn, setSoundOn, unlockAudio } from '../lib/chime'

const ITEMS: [string, string, string, string][] = [
  ['/', 'home', 'Today\'s plan', 'Your tasks for today'], ['/roadmap', 'map', '5-month plan', '20 weeks and checkpoints'], ['/lessons', 'book', 'Foundation lessons', '83 short lessons'],
  ['/vocab', 'note', 'Vocabulary', 'Your word notebook'], ['/journal', 'pen', 'Journal', 'Notes and mistakes'], ['/resources', 'link', 'Free resources', 'Official and trusted links'],
  ['/strategy', 'target', 'Study strategy', 'How this plan works'], ['/subscribe', 'card', 'Subscription', 'Plan and payments'],
]
const SAFETY = [
  'Never share your password, even with someone who says they are support.',
  'Check the web address before you log in. Do not log in from a link in a random message.',
  'Send payments only to the numbers shown inside the app, and keep your Transaction ID.',
  'Use a password here that you do not use anywhere else.',
]
export function More() {
  const { display, username, isAdmin, logout } = useAuth(), p = usePlanner(), { toast } = useToast()
  const { dark, toggle } = useTheme(), { billing } = useBilling()
  const payOn = !!billing?.billingEnabled // the Subscription entry only exists while billing is ON (and the server has said so)
  const [sound, setSound] = useState(soundOn())
  const [cur, setCur] = useState(''), [nw, setNw] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  async function change(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true)
    try { await post('/api/auth/password', { current: cur, next: nw }); toast('Password changed', 'good'); setCur(''); setNw('') } catch (x: any) { setErr(x?.message || 'Could not change the password.') } finally { setBusy(false) }
  }
  return (
    <div className="stack screen-in">
      <PageTitle title="More" sub={`${display || username}`} right={<CloudBadge />} />
      <InstallApp />
      {billing && !billing.billingEnabled && !isAdmin && <div className="card soft stack-s" role="status"><b>{FULL_ACCESS_TITLE}</b><span className="small muted">{FULL_ACCESS_TEXT}</span></div>}
      <div className="tiles">{ITEMS.filter(([to]) => !(to === '/subscribe' && (isAdmin || !payOn))).map(([to, ic, t, d]) => <Link key={to} to={to} className="card tap"><span className="ico-box"><Icon n={ic} size={22} /></span><span><b>{t}</b><br /><span className="small muted">{d}</span></span></Link>)}
        {isAdmin && <Link to="/admin" className="card tap"><span className="ico-box"><Icon n="shield" size={22} /></span><span><b>Admin panel</b></span></Link>}</div>
      <div className="card stack-s"><h2 className="h2">Settings</h2>
        <div className="seg" style={{ gridTemplateColumns: 'repeat(2,1fr)' }}><button className={!dark ? 'on' : ''} onClick={() => dark && toggle()}>Light</button><button className={dark ? 'on' : ''} onClick={() => !dark && toggle()}>Dark</button></div>
        <><div className="small muted">Sounds</div>
        <div className="seg" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}><button className={sound ? 'on' : ''} onClick={() => { setSound(true); setSoundOn(true); unlockAudio(); playChime(true) }}>On</button><button className={!sound ? 'on' : ''} onClick={() => { setSound(false); setSoundOn(false) }}>Off</button><button onClick={() => { unlockAudio(); playChime(true) }}>Test</button></div></>
        <label className="small muted">Study time per day</label>
        <div className="seg" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>{[[0.8, '~2 h'], [1, '~2.5 h'], [1.2, '~3 h']].map(([v, l]) => <button key={String(v)} className={p.s.mult === v ? 'on' : ''} onClick={() => p.update({ mult: v as number })}>{l}</button>)}</div>
        <label className="small muted">Target band</label>
        <input className="input" type="number" step="0.5" min="4" max="9" value={p.s.target} onChange={(e) => p.update({ target: Number(e.target.value) || 6 })} aria-label="Target band" />
        <label className="small muted">Exam date (optional)</label>
        <input className="input" type="date" value={p.s.exam} onChange={(e) => p.update({ exam: e.target.value })} aria-label="Exam date" />
        <label className="small muted">Plan start date</label>
        <input className="input" type="date" value={p.s.start} onChange={(e) => e.target.value && p.update({ start: e.target.value })} aria-label="Start date" />
        <div className="grid2"><Btn kind="outline" onClick={p.exportJson}>Export progress</Btn><Btn kind="outline" onClick={() => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json'; i.onchange = async () => { const f = i.files?.[0]; if (!f) return; { const ok = p.importJson(await f.text()); toast(ok ? 'Progress imported' : 'That file is not valid', ok ? 'good' : 'warn') } }; i.click() }}>Import</Btn></div></div>
      {!isAdmin && <form className="card stack-s" onSubmit={change}><h2 className="h2">Change password</h2>
        <input className="input" type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} placeholder="Current password" aria-label="Current password" required />
        <input className="input" type="password" autoComplete="new-password" value={nw} onChange={(e) => setNw(e.target.value)} placeholder="New password" aria-label="New password" required minLength={6} />
        <PasswordMeter value={nw} />
        {err && <div className="err" role="alert">{err}</div>}<Btn type="submit" loading={busy} kind="outline">Change password</Btn></form>}
      <div className="card safe stack-s"><h2 className="h2 row gap-s"><Icon n="shield" size={20} /> Stay safe</h2>
        <ul className="small" style={{ paddingLeft: 18, margin: 0 }}>{SAFETY.map((t) => <li key={t}>{t}</li>)}</ul></div>
      <Btn kind="danger" block onClick={logout}>Log out</Btn>
    </div>
  )
}
