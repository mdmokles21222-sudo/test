import { ContactLinks } from '../ui/ContactLinks'
import { FormEvent, useEffect, useState } from 'react'
import { useAuth } from '../lib/auth'
import { Link } from '../lib/router'
import { Btn } from '../ui/kit'
import { Wave } from '../ui/Wave'
import { PasswordMeter } from '../ui/PasswordMeter'
import { ApiError, get } from '../lib/api'

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Up late? Welcome' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Welcome back'
}

export function AuthScreen({ start = 'in' }: { start?: 'in' | 'up' }) {
  const { login, register, brand } = useAuth()
  const [picked, setMode] = useState<'in' | 'up'>(start)
  const mode = brand.signup ? picked : 'in' // /signup opened while sign-up is closed shows the login form
  const [u, setU] = useState(''), [p, setP] = useState(''), [p2, setP2] = useState('')
  const [show, setShow] = useState(false), [caps, setCaps] = useState(false)
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [notice] = useState(() => { try { const n = sessionStorage.getItem('auth_notice') || ''; sessionStorage.removeItem('auth_notice'); return n } catch { return '' } })

  const [cap, setCap] = useState<{ token: string; question: string } | null>(null), [ans, setAns] = useState('')
  const loadCap = () => { get('/api/auth/captcha').then((j) => { setCap(j.required ? { token: j.token, question: j.question } : null); setAns('') }).catch(() => {}) }
  useEffect(() => { if (mode === 'in') loadCap() }, [mode])

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('')
    if (mode === 'up' && p !== p2) return setErr('The two passwords do not match.')
    setBusy(true)
    try { mode === 'in' ? await login(u.trim(), p, cap ? { token: cap.token, answer: ans } : undefined) : await register(u.trim(), p) }
    catch (x) {
      setErr(x instanceof ApiError ? x.message : 'Could not connect. Please try again.')
      if (x instanceof ApiError && x.data?.captcha) { setCap(x.data.captcha); setAns('') } else loadCap()
    }
    finally { setBusy(false) }
  }
  const wa = brand.contact.whatsapp, fb = brand.contact.facebook
  return (
    <div className="auth">
      <div className="auth-card screen-in">
        <Link to="/" className="auth-back">← Home</Link>
        <div className="auth-hero">
          <div className="row gap-s">
            <img className="logo" style={{ width: 44, height: 44 }} src={`/brand/logo.png?v=${brand.logoV}`} alt="" onError={(e) => ((e.target as HTMLImageElement).style.display = 'none')} />
            <h1 className="h1">{brand.name}</h1>
          </div>
          <Wave n={11} />
          <p className="auth-hello">{greeting()}</p>
          <p>Speak without fear. Write, get kind feedback, and watch your band climb.</p>
          <div className="auth-chips"><span>Talk with Dania</span><span>Writing feedback</span><span>Your progress</span></div>
        </div>
        <div className="auth-form">
        <div className="card stack">
          {brand.signup && <div className="seg"><button className={mode === 'in' ? 'on' : ''} onClick={() => { setMode('in'); setErr('') }} type="button">Log in</button><button className={mode === 'up' ? 'on' : ''} onClick={() => { setMode('up'); setErr('') }} type="button">Create account</button></div>}
          {notice && <div className="notice">{notice}</div>}
          <form onSubmit={submit} className="stack" onKeyUp={(e) => setCaps(!!e.getModifierState?.('CapsLock'))}>
            <div><label className="lbl" htmlFor="u">Username</label><input id="u" className="input" value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" required minLength={3} maxLength={24} placeholder="e.g. rahim_01" /></div>
            <div><label className="lbl" htmlFor="p">Password</label><input id="p" className="input" type={show ? 'text' : 'password'} value={p} onChange={(e) => setP(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required minLength={mode === 'up' ? 6 : 1} /></div>
            {mode === 'in' && cap && <div><label className="lbl" htmlFor="cap">Security check: what is {cap.question} ?</label><input id="cap" className="input" inputMode="numeric" autoComplete="off" value={ans} onChange={(e) => setAns(e.target.value)} required maxLength={4} placeholder="Your answer" /><button type="button" className="tiny muted" style={{ background: 'none', border: 0, padding: '6px 0 0', textDecoration: 'underline', cursor: 'pointer' }} onClick={loadCap}>Show a different question</button></div>}
            {mode === 'up' && <div><label className="lbl" htmlFor="p2">Repeat password</label><input id="p2" className="input" type={show ? 'text' : 'password'} value={p2} onChange={(e) => setP2(e.target.value)} autoComplete="new-password" required /></div>}
            <div className="pw-tools"><label><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password</label>{caps && <b role="status">Caps Lock is on</b>}</div>
            {mode === 'up' && <PasswordMeter value={p} />}
            {err && <div className="err" role="alert">{err}</div>}
            <Btn type="submit" size="lg" block loading={busy}>{mode === 'in' ? 'Log in' : 'Create my account'}</Btn>
          </form>
          {mode === 'up' && <p className="tiny muted center">Username: 3-24 letters, numbers, dot, dash or underscore. Password: at least 6 characters.</p>}
          {!brand.signup && <p className="small muted center">Sign-up is closed. Ask the admin for an account.</p>}
          {brand.maxDevices === 1 && <p className="tiny muted center">One account works on one device. Logging in on a new device signs out the old one.</p>}
        </div>
        <ContactLinks whatsapp={wa} facebook={fb} message="Hello Fluently! I need help with my account." />
        </div>
      </div>
    </div>
  )
}
