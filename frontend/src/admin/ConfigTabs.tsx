import { useEffect, useState } from 'react'
import { get, put, post, patch, del } from '../lib/api'
import { Btn, Skeleton } from '../ui/kit'
import { Field, Switch, TabProps, fdate } from './bits'

const wrap = async (say: TabProps['say'], setBusy: (b: boolean) => void, fn: () => Promise<string | void>) => { setBusy(true); try { const m = await fn(); if (m) say(m) } catch (e: any) { say(e.message || 'Something went wrong.', false) } finally { setBusy(false) } }

export function ContactTab({ cfg, setCfg, say }: TabProps) {
  const [wa, setWa] = useState(cfg.contact.whatsapp), [fb, setFb] = useState(cfg.contact.facebook), [busy, setBusy] = useState(false)
  return (
    <div className="stack"><p className="small muted">Students see these on the subscription page so they can ask for help.</p>
      <Field label="WhatsApp number or link" hint="Example: 01712345678"><input className="input" value={wa} onChange={(e) => setWa(e.target.value)} /></Field>
      <Field label="Facebook page link or username"><input className="input" value={fb} onChange={(e) => setFb(e.target.value)} /></Field>
      <Btn kind="accent" loading={busy} onClick={() => wrap(say, setBusy, async () => { const j = await put('/api/admin/contact', { whatsapp: wa, facebook: fb }); setCfg(j); setWa(j.contact.whatsapp); setFb(j.contact.facebook); return 'Contact saved' })}>Save contact</Btn></div>
  )
}

export function SheetTab({ cfg, setCfg, say }: TabProps) {
  const [url, setUrl] = useState(cfg.sheetUrl), [secret, setSecret] = useState(''), [busy, setBusy] = useState(false)
  const send = (testOnly: boolean) => wrap(say, setBusy, async () => { const j = await put('/api/admin/sheet', { url, secret, testOnly }); if (!testOnly) { setCfg(j); setSecret('') } return j.message })
  return (
    <div className="stack"><p className="small muted">Accounts, progress and payments are stored in your spreadsheet. Status: <b>{cfg.storage === 'sheet' ? 'connected' : cfg.storage === 'local' ? 'using a local test file' : 'not connected'}</b>.</p>
      <Field label="Web App URL" hint="From Apps Script: Deploy > Web app. It looks like https://script.google.com/macros/s/.../exec"><input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/.../exec" /></Field>
      <Field label="API secret" hint={cfg.sheetSecretSet ? 'A secret is already saved. Leave empty to keep it.' : 'The API_SECRET value from Code.gs'}><input className="input" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} /></Field>
      <div className="grid2"><Btn kind="outline" loading={busy} onClick={() => send(true)}>Test connection</Btn><Btn kind="accent" loading={busy} onClick={() => send(false)}>{url.trim() ? 'Save' : 'Disconnect'}</Btn></div></div>
  )
}

export function BrandTab({ cfg, setCfg, say }: TabProps) {
  const [name, setName] = useState(cfg.brandName), [links, setLinks] = useState(''), [busy, setBusy] = useState(false)
  function pick() {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png'
    i.onchange = () => { const f = i.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = () => wrap(say, setBusy, async () => { setCfg(await post('/api/admin/logo', { dataUrl: r.result })); return 'Logo updated. Students may need to reopen the app to see it.' }); r.readAsDataURL(f) }
    i.click()
  }
  return (
    <div className="stack">
      <Field label="App name" hint="1 to 20 characters."><div className="row gap"><input className="input grow" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} /><Btn kind="accent" loading={busy} onClick={() => wrap(say, setBusy, async () => { setCfg(await put('/api/admin/brand', { name })); return 'Name saved' })}>Save</Btn></div></Field>
      <div className="card stack-s"><h2 className="h2">Logo</h2><div className="row gap"><img src={`/brand/icon-192.png?v=${cfg.logoV}`} width={72} height={72} alt="Current logo" style={{ borderRadius: 16 }} /><p className="small muted">PNG, square, at least 192x192 (512x512 is best), under 1.5 MB. Used on the home screen and in the app.</p></div>
        <div className="row gap"><Btn kind="outline" loading={busy} onClick={pick}>Upload PNG</Btn>{cfg.hasLogo && <Btn kind="danger" disabled={busy} onClick={() => wrap(say, setBusy, async () => { setCfg(await del('/api/admin/logo')); return 'Logo removed' })}>Remove</Btn>}</div></div>
      <div className="card stack-s"><h2 className="h2">Android app link file</h2><p className="small muted">Paste the assetlinks.json your APK builder gives you so the app opens without a browser bar. Status: <b>{cfg.hasAssetLinks ? 'saved' : 'none'}</b>.</p>
        <textarea className="textarea" rows={5} value={links} onChange={(e) => setLinks(e.target.value)} placeholder='[{"relation":["delegate_permission/common.handle_all_urls"], ...}]' aria-label="assetlinks.json" />
        <div className="row gap"><Btn kind="outline" loading={busy} disabled={!links.trim()} onClick={() => wrap(say, setBusy, async () => { setCfg(await put('/api/admin/assetlinks', { json: links })); setLinks(''); return 'Saved' })}>Save</Btn>{cfg.hasAssetLinks && <Btn kind="danger" disabled={busy} onClick={() => wrap(say, setBusy, async () => { setCfg(await del('/api/admin/assetlinks')); return 'Removed' })}>Remove</Btn>}</div></div>
    </div>
  )
}

type Check = { id: string; label: string; ok: boolean; detail: string }
export function SettingsTab({ cfg, setCfg, say }: TabProps) {
  const [busy, setBusy] = useState(false), [cur, setCur] = useState(''), [nw, setNw] = useState('')
  const [sys, setSys] = useState<{ checks: Check[]; node: string; uptimeMin: number } | null>(null)
  const [checking, setChecking] = useState(false), [wsRes, setWsRes] = useState<Check | null>(null)
  const runCheck = async () => {
    setChecking(true)
    try {
      const [j, ws] = await Promise.all([get('/api/admin/system'), wsCheck()])
      setSys(j); setWsRes(ws)
    } catch (e) { say((e as Error).message, false) } finally { setChecking(false) }
  }
  const browser: Check[] = [
    { id: 'https', label: 'HTTPS (needed for microphone and phone notifications)', ok: location.protocol === 'https:' || location.hostname === 'localhost', detail: 'This site is opened over http. Turn on HTTPS / SSL in your hosting panel.' },
    { id: 'mic', label: 'Microphone available in this browser', ok: typeof navigator.mediaDevices?.getUserMedia === 'function', detail: 'This browser cannot use the microphone on this page. Live Voice needs HTTPS and a browser that allows the microphone.' },
    { id: 'pwa', label: 'Installable app and phone notifications supported here', ok: 'serviceWorker' in navigator && 'PushManager' in window, detail: 'This browser does not support installing the app or phone notifications.' },
  ]
  return (
    <div className="stack">
      <Switch on={cfg.allowSignup} onChange={(v) => wrap(say, setBusy, async () => { setCfg(await put('/api/admin/settings', { allowSignup: v })); return v ? 'New sign-ups are open' : 'New sign-ups are closed' })} label="Allow new students to create accounts" />
      <Field label="Devices per account" hint="When a student signs in on a new device, the oldest one is signed out."><div className="seg" style={{ gridTemplateColumns: 'repeat(5,1fr)' }}>{[1, 2, 3, 4, 5].map((n) => <button key={n} className={cfg.maxDevices === n ? 'on' : ''} disabled={busy} onClick={() => wrap(say, setBusy, async () => { setCfg(await put('/api/admin/settings', { maxDevices: n })); return `${n} device${n > 1 ? 's' : ''} per account` })}>{n}</button>)}</div></Field>
      <div className="card stack-s"><h2 className="h2">Admin password</h2>{cfg.adminDefaultPassword && <div className="err">You are still using the default password. Please change it now.</div>}
        <input className="input" type="password" autoComplete="current-password" placeholder="Current password" value={cur} onChange={(e) => setCur(e.target.value)} aria-label="Current admin password" />
        <input className="input" type="password" autoComplete="new-password" placeholder="New password (min 6)" value={nw} onChange={(e) => setNw(e.target.value)} aria-label="New admin password" />
        <Btn kind="accent" loading={busy} disabled={!cur || nw.length < 6} onClick={() => wrap(say, setBusy, async () => { setCfg(await post('/api/admin/password', { current: cur, next: nw })); setCur(''); setNw(''); return 'Password changed' })}>Change password</Btn></div>
      <div className="card stack-s"><h2 className="h2">System check</h2>
        <p className="small muted">Run this after you host the app. Anything red tells you what to ask your hosting provider.</p>
        <div className="row"><Btn kind="outline" loading={checking} onClick={runCheck}>{sys ? 'Run check again' : 'Run check'}</Btn></div>
        {sys && (() => {
          const all = [...sys.checks, ...browser, ...(wsRes ? [wsRes] : [])], bad = all.filter((c) => !c.ok)
          return <div className="sc" aria-live="polite">
            <div className={`sc-sum ${bad.length ? 'bad' : 'ok'}`}><span className={`light ${bad.length ? 'bad' : 'ok'}`} />{bad.length ? `${bad.length} of ${all.length} need attention` : `All ${all.length} checks passed`}</div>
            {all.map((c, k) => <div key={c.id} className="sc-row" style={{ animationDelay: `${k * 45}ms` }} title={c.detail}>
              <span className={`light ${c.ok ? 'ok' : 'bad'}`} aria-label={c.ok ? 'OK' : 'Needs attention'} />
              <div className="grow"><div className="sc-name">{c.label}</div>{!c.ok && <div className="sc-hint">{c.detail}</div>}</div>
            </div>)}
          </div>
        })()}
        {sys && <p className="tiny muted">Node {sys.node} · running {sys.uptimeMin} min · phones registered {cfg.pushDevices}</p>}</div>
    </div>
  )
}

/** Opens a real WebSocket to the server, the same kind Live Voice uses, so a host that blocks WebSocket shows up here. */
function wsCheck(): Promise<Check> {
  return new Promise((resolve) => {
    const label = 'WebSocket (needed for Live Voice)'
    const bad = { id: 'ws', label, ok: false, detail: 'WebSocket connections are blocked or not enabled. Ask your hosting provider to enable WebSocket for this app.' }
    let done = false
    const finish = (c: Check) => { if (!done) { done = true; clearTimeout(t); try { ws.close() } catch { /* already closed */ } resolve(c) } }
    let ws: WebSocket
    const t = setTimeout(() => finish(bad), 6000)
    try {
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws-check`) // SECURITY PATCH: cookie carries auth now
      ws.onopen = () => finish({ id: 'ws', label, ok: true, detail: 'WebSocket connection works.' })
      ws.onerror = () => finish(bad)
    } catch { finish(bad) }
  })
}
