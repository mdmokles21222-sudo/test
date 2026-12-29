import { useEffect, useState, ReactNode } from 'react'
import { get, post, put, del, patch } from '../lib/api'
import { Btn } from '../ui/kit'
import { Offer, reloadOffer, serverNow, syncClock } from '../lib/offer'
import { OfferBar } from '../ui/OfferBar'
type Say = (m: string, ok?: boolean) => void
const shrink = async (f: File) => { const im = await createImageBitmap(f), k = Math.min(1, 1000 / im.width), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.8) }

const localInput = (ms: number) => (ms ? new Date(ms - new Date(ms).getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')

function Switch({ label, on, onChange, disabled }: { label: string; on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <label className="ofsw"><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange(e.target.checked)} /><i aria-hidden="true" /><span>{label}</span></label>
}

const THEMES: [string, string][] = [['citron', 'Fluently'], ['forest', 'Night'], ['clay', 'Amber'], ['plain', 'White']]

function Part({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="part"><legend>{title}</legend>{children}</fieldset>
}

/** The promotional strip: settings and a live preview of exactly what visitors will see. */
function OfferCard({ say }: { say: Say }) {
  const [o, setO] = useState<any>(null), [promos, setPromos] = useState<any[]>([])
  useEffect(() => {
    get('/api/offers-admin/offer').then((j) => { syncClock(j.now); setO(j.offer) }).catch((e) => say(e.message, false))
    get('/api/offers-admin/promos').then((j) => setPromos(j.promos)).catch(() => undefined)
  }, [])
  if (!o) return null
  const set = (patch: any) => setO((x: any) => ({ ...x, ...patch }))
  const save = async (next: any) => {
    try {
      const j = await post('/api/offers-admin/offer', next); setO(j.offer); reloadOffer()
      say(!j.offer.enabled ? 'Offer is off.' : j.offer.start > serverNow() ? 'Offer is scheduled.' : 'Offer is live.')
    } catch (e: any) { say(e.message, false) }
  }
  const promo = promos.find((p) => p.code === o.code)
  const percent = o.couponOn && !o.external && promo ? Number(promo.percent) : 0
  const state = !o.enabled ? 'Off' : o.end && o.end <= serverNow() ? 'Ended' : o.start > serverNow() ? 'Scheduled' : 'Live'
  const preview: Offer = {
    title: o.title || (percent ? `${percent}% off` : 'Limited time offer'), description: o.description, discount: o.discount || (percent ? `${percent}% off` : ''),
    percent, code: o.couponOn ? o.code : '', couponText: o.couponText, cta: o.ctaOn && o.ctaUrl ? { text: o.ctaText || 'See offer', url: o.ctaUrl, newTab: o.ctaNewTab } : null,
    theme: o.theme, countdown: o.countdown && o.end > serverNow(), end: o.end > serverNow() ? o.end : 0, showHome: o.showHome, showAccount: o.showAccount, updated: 0,
  }
  const when = (key: 'start' | 'end', label: string) => <label className="small">{label}<input className="input" type="datetime-local" value={localInput(o[key])} onChange={(e) => set({ [key]: e.target.value ? Date.parse(e.target.value) : 0 })} /></label>
  const text = (key: string, label: string, max: number, hint: string) => <label className="small">{label}<input className="input" value={o[key]} maxLength={max} placeholder={hint} onChange={(e) => set({ [key]: e.target.value })} /></label>
  return <div className="card stack-s">
    <div className="row between gap"><h2 className="h2">Promotional offer</h2><span className={`tag ${state === 'Live' ? 'good' : ''}`}>{state}</span></div>
    <div className="preview" aria-label="Live preview"><small className="tiny muted bold">LIVE PREVIEW</small><OfferBar offer={preview} preview /></div>
    <Part title="General offer settings">
      {text('title', 'Offer title', 60, 'New Year study offer')}
      {text('description', 'Description', 140, 'One short sentence')}
      {text('discount', 'Discount label', 24, percent ? `${percent}% off` : 'Save 25%')}
    </Part>
    <Part title="Homepage visibility"><Switch label="Show on the public home page" on={o.showHome} onChange={(v) => set({ showHome: v })} /></Part>
    <Part title="Dashboard visibility"><Switch label="Show after login" on={o.showAccount} onChange={(v) => set({ showAccount: v })} /></Part>
    <Part title="Design customization"><div className="row wrap gap">{THEMES.map(([id, name]) => <button key={id} type="button" className={`swatch th-${id} ${o.theme === id ? 'on' : ''}`} aria-pressed={o.theme === id} onClick={() => set({ theme: id })}>{name}</button>)}</div></Part>
    <Part title="Countdown settings">
      {when('start', 'Starts (empty = now)')}
      {when('end', 'Ends')}
      <Switch label="Show the countdown" on={o.countdown} onChange={(v) => set({ countdown: v })} />
    </Part>
    <Part title="CTA settings">
      <Switch label="Show a button" on={o.ctaOn} onChange={(v) => set({ ctaOn: v })} />
      {o.ctaOn && <>{text('ctaText', 'Button text', 30, 'See offer')}{text('ctaUrl', 'Destination', 300, 'https://... or /subscribe')}<Switch label="Open in a new tab" on={o.ctaNewTab} onChange={(v) => set({ ctaNewTab: v })} /></>}
    </Part>
    <Part title="Coupon settings">
      <Switch label="Show a coupon with a Copy button" on={o.couponOn} onChange={(v) => set({ couponOn: v })} />
      {o.couponOn && <>
        <label className="small">Coupon code<input className="input" list="promo-codes" value={o.code} maxLength={24} onChange={(e) => set({ code: e.target.value.toUpperCase() })} /></label>
        <datalist id="promo-codes">{promos.filter((p) => !p.users).map((p) => <option key={p.id} value={p.code}>{p.percent}%</option>)}</datalist>
        {!o.external && <p className="tiny muted">{promo ? `Fluently code, ${promo.percent}% off at checkout.` : 'Make this code in the Promo codes tab first, so checkout accepts it.'}</p>}
        {text('couponText', 'Coupon label', 40, 'Use code')}
        <Switch label="This code is for another website" on={o.external} onChange={(v) => set({ external: v })} />
        {!o.external && <Switch label="Stop the code when the offer ends" on={o.stopCode} onChange={(v) => set({ stopCode: v })} />}
      </>}
    </Part>
    <div className="row wrap gap">
      <Btn kind="accent" onClick={() => save({ ...o, enabled: true })}>{o.enabled ? 'Save and publish' : 'Turn offer on'}</Btn>
      {o.enabled ? <Btn kind="outline" onClick={() => save({ ...o, enabled: false })}>Turn offer off</Btn> : <Btn kind="outline" onClick={() => save({ ...o, enabled: false })}>Save as draft</Btn>}
    </div>
  </div>
}

/** The "N days free" wording on the home page. It saves to the same billing settings as the Billing tab. */
function TrialCard({ say }: { say: Say }) {
  const [b, setB] = useState<any>(null), [days, setDays] = useState('')
  useEffect(() => { get('/api/admin/billing').then((j) => { setB(j.billing); setDays(String(j.billing.trialDays)) }).catch((e) => say(e.message, false)) }, [])
  if (!b) return null
  const save = async () => {
    try {
      // read again first, so plans or numbers changed in the Billing tab are never overwritten with old values
      const now = (await get('/api/admin/billing')).billing
      const j = await put('/api/admin/billing', { ...now, trialDays: days }); setB(j.billing); setDays(String(j.billing.trialDays)); say(`Free trial is now ${j.billing.trialDays} days.`)
    } catch (e: any) { say(e.message, false) }
  }
  return <div className="card stack-s"><h2 className="h2">Free trial days</h2>
    <p className="small muted">This is the "days free" number on the home page. It also changes how long current trial users have left.{!b.enabled && ' Charging is off now, so the home page does not mention a trial.'}</p>
    <div className="row gap"><input className="input grow" type="number" min={0} max={365} aria-label="Free trial days on home page" value={days} onChange={(e) => setDays(e.target.value)} /><Btn onClick={save}>Save days</Btn></div>
  </div>
}

export function BannerTab({ say }: { say: Say }) {
  const blank = { title: '', text: '', users: '', image: '', start: '', end: '', buttonText: '', buttonLink: '', showHome: false, showAccount: true }
  const [f, setF] = useState(blank), [list, setList] = useState<any[]>([])
  const set = (patch: Partial<typeof blank>) => setF((x) => ({ ...x, ...patch }))
  const load = () => get('/api/offers-admin/banners').then((j) => setList(j.banners)).catch((e) => say(e.message, false))
  useEffect(() => { void load() }, [])
  const fail = (e: any) => say(e.message, false)
  const send = async () => { try { await post('/api/offers-admin/banners', { ...f, start: f.start ? Date.parse(f.start) : 0, end: f.end ? Date.parse(f.end) : 0 }); setF(blank); say('Banner published.'); await load() } catch (e: any) { fail(e) } }
  const change = (id: string, body: any) => patch(`/api/offers-admin/banners/${id}`, body).then(load).catch(fail)
  const targeted = !!f.users.trim()
  return <div className="stack-s"><TrialCard say={say} /><OfferCard say={say} />
    <div className="card stack-s"><h2 className="h2">New banner (popup)</h2>
      <input type="file" accept="image/*" aria-label="Banner image" onChange={(e) => { const file = e.target.files?.[0]; if (file) shrink(file).then((image) => set({ image })).catch(() => say('Could not read the image.', false)) }} />
      {f.image && <img src={f.image} alt="" style={{ maxWidth: '100%', borderRadius: 12 }} />}
      <input className="input" value={f.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} placeholder="Title (optional)" aria-label="Banner title" />
      <textarea className="textarea" rows={3} value={f.text} onChange={(e) => set({ text: e.target.value })} maxLength={500} placeholder="Banner text" />
      <input className="input" value={f.buttonText} maxLength={40} onChange={(e) => set({ buttonText: e.target.value })} placeholder="Button text (optional)" aria-label="Button text" />
      <input className="input" value={f.buttonLink} maxLength={300} onChange={(e) => set({ buttonLink: e.target.value })} placeholder="Button link: https://... or /signup, /subscribe" aria-label="Button link" />
      <input className="input" value={f.users} onChange={(e) => set({ users: e.target.value, ...(e.target.value.trim() ? { showHome: false } : {}) })} placeholder="Usernames, comma separated (empty = all users)" />
      <label className="small">Start (empty = now)<input className="input" type="datetime-local" value={f.start} onChange={(e) => set({ start: e.target.value })} /></label>
      <label className="small">End (empty = no end)<input className="input" type="datetime-local" value={f.end} onChange={(e) => set({ end: e.target.value })} /></label>
      <div className="row wrap gap-l"><Switch label="Home page" on={f.showHome} disabled={targeted} onChange={(v) => set({ showHome: v })} /><Switch label="After login" on={f.showAccount} onChange={(v) => set({ showAccount: v })} /></div>
      <Btn kind="accent" onClick={send}>Publish</Btn></div>
    {list.map((b) => <div key={b.id} className="card stack-s banner-row">
      <div className="small">{b.title || b.text || 'Image banner'}<div className="tiny muted">{b.users.join(', ') || 'All users'} · {b.active === false ? 'Off' : 'On'} · {b.start ? new Date(b.start).toLocaleString() : 'now'} → {b.end ? new Date(b.end).toLocaleString() : 'no end'}</div></div>
      <div className="row wrap gap-l"><Switch label="Home page" on={b.showHome} disabled={!!b.users.length} onChange={(v) => change(b.id, { showHome: v })} /><Switch label="After login" on={b.showAccount} onChange={(v) => change(b.id, { showAccount: v })} /></div>
      <div className="row gap"><Btn size="sm" kind="outline" onClick={() => change(b.id, { active: b.active === false })}>{b.active === false ? 'Turn on' : 'Turn off'}</Btn><Btn size="sm" kind="danger" onClick={() => del(`/api/offers-admin/banners/${b.id}`).then(load).catch(fail)}>Delete</Btn></div>
    </div>)}
  </div>
}

export function PromoTab({ say }: { say: Say }) {
  const empty = { code: '', percent: '', maxUses: '', perUser: '', users: '' }
  const [f, setF] = useState(empty), [list, setList] = useState<any[]>([]), [tries, setTries] = useState<any[]>([])
  const load = () => get('/api/offers-admin/promos').then((j) => { setList(j.promos); setTries(j.attempts) }).catch((e) => say(e.message, false))
  useEffect(() => { void load() }, [])
  const save = async (p: any) => { try { await post('/api/offers-admin/promos', p); setF(empty); say('Saved.'); await load() } catch (e: any) { say(e.message, false) } }
  const field = (k: keyof typeof empty, ph: string, type = 'text') => <input className="input" type={type} value={f[k]} placeholder={ph} aria-label={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
  return <div className="stack-s"><div className="card stack-s"><h2 className="h2">New promo code</h2>
    {field('code', 'Code, e.g. EID25')}{field('percent', 'Discount %', 'number')}{field('maxUses', 'Total uses (empty = no limit)', 'number')}{field('perUser', 'Uses per user (empty = 1)', 'number')}{field('users', 'Only these usernames (empty = all)')}
    <Btn kind="accent" onClick={() => save(f)}>Save code</Btn></div>
    {list.map((p) => <div key={p.id} className="card row between gap"><div className="grow"><b>{p.code}</b> · {p.percent}%<div className="tiny muted">{p.active === 'yes' ? 'On' : 'Off'} · total {Number(p.maxUses) || 'no limit'} · per user {Number(p.perUser) || 1} · {p.users || 'all users'}{p.expires ? ` · ends ${new Date(p.expires).toLocaleString()}` : ''}</div></div>
      <Btn size="sm" kind="outline" onClick={() => save({ ...p, active: p.active === 'yes' ? 'no' : 'yes' })}>{p.active === 'yes' ? 'Turn off' : 'Turn on'}</Btn><Btn size="sm" kind="danger" onClick={() => del(`/api/offers-admin/promos/${p.id}`).then(load).catch((e) => say(e.message, false))}>Delete</Btn></div>)}
    <div className="card stack-s"><h2 className="h2">Tries by user</h2><div style={{ overflowX: 'auto' }}><table className="small" style={{ width: '100%', textAlign: 'left' }}>
      <thead><tr>{['Username', 'Code', 'Tries', 'True', 'False', 'Used'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{tries.map((t) => <tr key={t.id}><td>{t.username}</td><td>{t.code}</td><td>{t.tries}</td><td>{t.right}</td><td>{t.wrong}</td><td>{t.used}</td></tr>)}</tbody></table></div></div>
  </div>
}
