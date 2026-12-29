import { FormEvent, useCallback, useEffect, useState } from 'react'
import { get, post, patch, del, ApiError } from '../lib/api'
import { Btn, Skeleton } from '../ui/kit'

type Prov = { id: string; label: string; keys: number; enabledKeys: number; validKeys: number; state: string; cooldown: number; model: string }
type KeyRow = { id: string; provider: string; providerLabel: string; label: string; masked: string; enabled: boolean; env: boolean; accountIdSet?: boolean; status: { state: string; text: string }; testedAt: number | null; kind: string | null; method: string | null; detail: string; lastOkAt: number | null; lastFailAt: number | null; cooldownSec: number; category?: string }
type Counts = { total: number; active: number; failed: number; disabled: number; cooldown: number; unverified: number }
type Monitor = { total: Counts; providers: (Counts & { id: string; label: string; availability: string })[]; lastSuccessAt: number | null; lastFailureAt: number | null; checking: boolean; config: { enabled: boolean; intervalMin: number } }
type Task = { id: string; label: string; note: string; fixed: boolean; primary: string; backups: string[]; order: string[]; compat: Record<string, string[]> }
type Act = { t: number; task: string; provider: string; status: string; event: string }
type Data = { overview: { providers: Prov[]; totalKeys: number; status: { level: string; text: string }; voice: { ok: boolean; text: string } }; keys: KeyRow[]; tasks: Task[]; activity: Act[]; monitor: Monitor | null }

const LIGHT: Record<string, string> = { HEALTHY: 'ok', DEGRADED: 'warn', RATE_LIMITED: 'warn', UNAVAILABLE: 'bad', NOT_CONFIGURED: 'off', DISABLED: 'off' }
const WORD: Record<string, string> = { HEALTHY: 'Working', DEGRADED: 'Slow', RATE_LIMITED: 'Limit reached', UNAVAILABLE: 'Not responding', NOT_CONFIGURED: 'No key', NO_KEYS: 'No key yet', DISABLED: 'Off' }
const KEYLIGHT: Record<string, string> = { valid: 'ok', invalid: 'bad', error: 'warn', unknown: 'off' }
const CAT: Record<string, string> = { active: 'Working', failed: 'Failed', disabled: 'Disabled', cooldown: 'Cooldown', unverified: 'Not tested' }
const CATLIGHT: Record<string, string> = { active: 'ok', failed: 'bad', disabled: 'off', cooldown: 'warn', unverified: 'off' }
const INTERVALS = [15, 30, 60, 120, 360, 720, 1440]
const OVER: Record<string, string> = { ok: 'ok', backup: 'warn', attention: 'bad' }
const ago = (t?: number | null) => (t ? when(t) : 'never')
const when = (t: number) => { const s = Math.max(0, Math.round((Date.now() - t) / 1000)); if (s < 60) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`; return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }

export function AiTab({ say }: { say: (m: string, ok?: boolean) => void }) {
  const [d, setD] = useState<Data | null>(null), [busy, setBusy] = useState('')
  const [prov, setProv] = useState('groq'), [name, setName] = useState(''), [key, setKey] = useState(''), [acct, setAcct] = useState('')
  const load = useCallback(() => get<Data>('/api/ai-admin').then(setD).catch((e) => say(e.message, false)), [say])
  useEffect(() => { void load() }, [load])
  const act = async (tag: string, fn: () => Promise<any>, okMsg?: string) => {
    setBusy(tag)
    try {
      const j = await fn()
      if (j && j.overview) setD(j)
      if (j && j.run) say(j.run.running ? 'A check is already running. Results will appear here when it finishes.' : j.run.checked === 0 ? 'Nothing needed re-testing: recent results are still fresh.' : `Checked ${j.run.checked} key${j.run.checked === 1 ? '' : 's'}: ${j.run.ok} working, ${j.run.failed} not working.`, !j.run.running && j.run.failed === 0)
      else if (j && j.test) say(j.test.text + (j.test.state === 'valid' ? '' : j.test.detail ? ` ${j.test.detail}` : ''), j.test.state === 'valid')
      else if (okMsg) say(okMsg)
    } catch (e) { say(e instanceof ApiError ? e.message : 'Something went wrong.', false) }
    setBusy('')
  }
  if (!d) return <Skeleton h={240} />
  const o = d.overview, m = d.monitor
  const pm = (id: string) => m?.providers.find((p) => p.id === id)
  const count = (id: string) => o.providers.find((p) => p.id === id)?.keys ?? 0
  // Changing one slot to a provider that is already in another slot swaps the two, so the order always stays complete.
  const setOrder = (t: Task, slot: number, pid: string) => {
    const next = [...t.order], from = next.indexOf(pid), prev = next[slot]
    next[slot] = pid
    if (from >= 0 && from !== slot) next[from] = prev
    void act('p' + t.id, () => post('/api/ai-admin/tasks/' + t.id, { order: next }), 'Priority saved.')
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void act('add', async () => { const j = await post('/api/ai-admin/keys', { provider: prov, label: name.trim(), key: key.trim(), accountId: acct.trim() }); setKey(''); setName(''); setAcct(''); return j }, 'API key added.')
  }
  return (
    <div className="stack">
      <section className="card stack-s" aria-label="AI overview">
        <div className="row between gap"><h2>AI overview</h2><span className="row gap-s small bold"><i className={`light ${OVER[o.status.level]}`} aria-hidden="true" />{o.status.level === 'ok' ? 'Healthy' : o.status.level === 'backup' ? 'Using a backup' : 'Needs attention'}</span></div>
        <p className="small muted">{o.status.text}</p>
        <div className="ai-prov">
          {o.providers.map((p) => (
            <div key={p.id} className="ai-p"><i className={`light ${LIGHT[p.state] || 'off'}`} aria-hidden="true" /><div><b>{p.label}</b><span className="tiny muted">{WORD[p.state] || p.state}</span>{pm(p.id) && <span className="tiny"><b>{pm(p.id)!.active}</b> of {pm(p.id)!.total} active</span>}{pm(p.id) && (pm(p.id)!.failed + pm(p.id)!.disabled + pm(p.id)!.cooldown + pm(p.id)!.unverified > 0) && <span className="tiny muted">{[['failed', 'failed'], ['disabled', 'disabled'], ['cooldown', 'cooldown'], ['unverified', 'not tested']].filter(([k]) => (pm(p.id) as any)[k] > 0).map(([k, w]) => `${(pm(p.id) as any)[k]} ${w}`).join(' · ')}</span>}</div></div>
          ))}
        </div>
        {m ? (
          <>
            <div className="grid3" aria-label="API key health">
              <div className="stat"><b>{m.total.total}</b><span>Total keys</span></div>
              <div className="stat ok"><b>{m.total.active}</b><span>Active</span></div>
              <div className="stat bad"><b>{m.total.failed}</b><span>Failed</span></div>
              <div className="stat"><b>{m.total.disabled}</b><span>Disabled</span></div>
              <div className="stat warn"><b>{m.total.cooldown}</b><span>Cooldown</span></div>
              <div className="stat"><b>{m.total.unverified}</b><span>Not tested</span></div>
            </div>
            <p className="tiny muted">Active means the last check succeeded. A key that was only added or switched on counts as Not tested until it passes a check.</p>
            <div className="row between gap small"><span className="muted">Last successful test</span><b>{ago(m.lastSuccessAt)}</b></div>
            <div className="row between gap small"><span className="muted">Last failed test</span><b>{ago(m.lastFailureAt)}</b></div>
            <div className="row gap-s">
              <Btn size="sm" loading={busy === 'all' || m.checking} disabled={!!busy && busy !== 'all'} onClick={() => void act('all', () => post('/api/ai-admin/test-all'))}>Test all</Btn>
              <Btn kind="outline" size="sm" loading={busy === 'refresh'} disabled={!!busy && busy !== 'refresh'} onClick={() => void act('refresh', () => post('/api/ai-admin/refresh'))}>Refresh status</Btn>
            </div>
            <div className="ai-mon">
              <div className="row between gap small"><span><b>Automatic checks</b> <span className="muted">(no AI tokens used)</span></span>
                <button type="button" role="switch" aria-checked={m.config.enabled} aria-label="Automatic key checks" className={`tgl ${m.config.enabled ? 'on' : ''}`} disabled={!!busy} onClick={() => void act('mon', () => patch('/api/ai-admin/monitor', { enabled: !m.config.enabled }))}><i /></button></div>
              <label className="row between gap small"><span className="muted">Check about every</span>
                <select className="input ai-sel" aria-label="Automatic check interval" value={m.config.intervalMin} disabled={!!busy || !m.config.enabled} onChange={(e) => void act('mon', () => patch('/api/ai-admin/monitor', { intervalMin: Number(e.target.value) }), 'Check interval saved.')}>
                  {(INTERVALS.includes(m.config.intervalMin) ? INTERVALS : [...INTERVALS, m.config.intervalMin].sort((a, b) => a - b)).map((n) => <option key={n} value={n}>{n < 60 ? `${n} minutes` : n === 60 ? 'hour' : n % 60 === 0 ? `${n / 60} hours` : `${n} minutes`}</option>)}
                </select></label>
              <p className="tiny muted">Only enabled keys that need it are checked: never tested, failed, or without a recent success. Keys in a cooldown are skipped.</p>
            </div>
          </>
        ) : <div className="row between gap small"><span className="muted">Total API keys</span><b>{o.totalKeys}</b></div>}
        <div className="row gap-s small"><i className={`light ${o.voice.ok ? 'ok' : 'bad'}`} aria-hidden="true" /><span>{o.voice.text}</span></div>
      </section>

      <section className="card stack-s" aria-label="API keys">
        <h2>API keys</h2>
        <div className="grid4">
          <div className="stat"><b>{count('groq')}</b><span>Groq</span></div>
          <div className="stat"><b>{count('gemini')}</b><span>Gemini</span></div>
          <div className="stat"><b>{count('cloudflare')}</b><span>Cloudflare</span></div>
          <div className="stat"><b>{o.totalKeys}</b><span>Total</span></div>
        </div>
        <form className="stack-s" onSubmit={submit}>
          <label className="stack-s"><span className="small bold">Provider</span>
            <select className="input" value={prov} onChange={(e) => setProv(e.target.value)} aria-label="Provider">
              <option value="groq">Groq</option><option value="cloudflare">Cloudflare</option><option value="gemini">Gemini</option>
            </select></label>
          <label className="stack-s"><span className="small bold">Account name <span className="muted">(optional)</span></span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Main account" autoComplete="off" /></label>
          {prov === 'cloudflare' && <label className="stack-s"><span className="small bold">Account ID <span className="muted">(optional)</span></span>
            <input className="input" value={acct} onChange={(e) => setAcct(e.target.value)} placeholder="Found automatically if your token sees one account" autoComplete="off" spellCheck={false} /></label>}
          <label className="stack-s"><span className="small bold">API key</span>
            <input className="input" type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste the key" autoComplete="new-password" spellCheck={false} /></label>
          <Btn type="submit" block loading={busy === 'add'} disabled={key.trim().length < 8}>Add key</Btn>
        </form>
        {d.keys.length === 0 ? <p className="small muted">No keys yet. Add one above.</p> : (
          <ul className="ai-keys">
            {d.keys.map((k) => (
              <li key={k.id} className={`ai-key ${k.enabled ? '' : 'dim'}`}>
                <div className="row between gap">
                  <div className="ai-kmain"><b>{k.providerLabel}</b><span className="small">{k.label}</span><code className="tiny">{k.masked}</code></div>
                  <button type="button" role="switch" aria-checked={k.enabled} aria-label={`${k.enabled ? 'Disable' : 'Enable'} ${k.label}`} className={`tgl ${k.enabled ? 'on' : ''}`} disabled={!!busy} onClick={() => void act('t' + k.id, () => patch('/api/ai-admin/keys/' + k.id, { enabled: !k.enabled }))}><i /></button>
                </div>
                <div className="row gap-s small"><i className={`light ${CATLIGHT[k.category || ''] || KEYLIGHT[k.status.state] || 'off'}`} aria-hidden="true" /><span>{k.category ? <b>{CAT[k.category]}</b> : null}{k.category ? ': ' : ''}{k.status.text}</span></div>
                <div className="tiny muted">{k.testedAt ? `Last checked ${ago(k.testedAt)}` : 'Never checked'}{k.lastOkAt ? ` · last success ${ago(k.lastOkAt)}` : ''}{k.lastFailAt && k.status.state !== 'valid' ? ` · last failure ${ago(k.lastFailAt)}` : ''}{k.method === 'inference' ? ' · tiny test request' : ''}</div>
                {k.status.state !== 'valid' && k.detail && <div className="tiny muted">{k.detail}</div>}
                <div className="row gap-s">
                  <Btn kind="outline" size="sm" loading={busy === 'test' + k.id} onClick={() => void act('test' + k.id, () => post(`/api/ai-admin/keys/${k.id}/test`))}>Test</Btn>
                  {!k.env && <Btn kind="ghost" size="sm" disabled={!!busy} onClick={() => { if (window.confirm(`Delete the ${k.providerLabel} key "${k.label}"?`)) void act('d' + k.id, () => del('/api/ai-admin/keys/' + k.id), 'API key deleted.') }}>Delete</Btn>}
                  {k.env && <span className="tiny muted">Set on the server</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card stack-s" aria-label="Task preferences">
        <h2>Task preferences</h2>
        <p className="small muted">Pick the main provider for each job, then the backup order. If the main one is busy, down or out of API limit, the app tries 1st priority, then 2nd, and so on. Providers without a key are skipped.</p>
        <ul className="ai-tasks">
          {d.tasks.map((t) => (
            <li key={t.id} className="ai-task stack-s">
              <h3 className="ai-th">{t.label}</h3>
              {t.fixed ? (
                <div className="ai-fixed"><b className="small">Always uses Gemini</b><span className="tiny muted">{t.note || 'Needs live audio, which only Gemini can do here.'}</span><span className="chip on">Gemini</span></div>
              ) : (
                <ol className="ai-order">
                  {t.order.map((pid, slot) => (
                    <li key={slot} className="row between gap">
                      <span className="small"><b>{slot + 1}.</b> {['1st', '2nd', '3rd', '4th', '5th'][slot] || `${slot + 1}th`} priority</span>
                      <select className="input ai-sel" aria-label={`${t.label}: ${['1st', '2nd', '3rd', '4th', '5th'][slot] || `${slot + 1}th`} priority`} value={pid} disabled={!!busy} onChange={(e) => setOrder(t, slot, e.target.value)}>
                        {o.providers.map((p) => <option key={p.id} value={p.id}>{p.label}{p.enabledKeys ? '' : ' (no key)'}</option>)}
                      </select>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="card stack-s" aria-label="Recent activity">
        <h2>Recent activity</h2>
        {d.activity.length === 0 ? <p className="small muted">Nothing yet. Activity shows up here as students use the app.</p> : (
          <ul className="ai-act">
            {d.activity.map((a, i) => (
              <li key={i} className="ai-a"><i className={`light ${a.status === 'info' ? 'off' : a.status} `} aria-hidden="true" /><div><span className="small">{a.event}</span><span className="tiny muted">{[a.task, a.provider].filter(Boolean).join(' · ')}{a.task || a.provider ? ' · ' : ''}{when(a.t)}</span></div></li>
            ))}
          </ul>
        )}
        <Btn kind="ghost" size="sm" onClick={() => void load()}>Refresh</Btn>
      </section>
    </div>
  )
}
