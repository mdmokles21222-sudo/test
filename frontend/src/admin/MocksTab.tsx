import { useCallback, useEffect, useRef, useState } from 'react'
import { get, post, patch, del, rawFetch, ApiError } from '../lib/api'
import { Btn, Skeleton } from '../ui/kit'

type M = { id: string; title: string; created: number; done: Record<string, boolean>; ready: boolean; enabled: boolean; completedBy: number; hasWriting?: boolean; hasChart?: boolean; speakingCue?: string; speakingAt?: number; sameSpeaking?: string[] }
const NAMES: Record<string, string> = { L1: 'Listening 1', L2: 'Listening 2', L3: 'Listening 3', L4: 'Listening 4', R1: 'Reading 1', R2: 'Reading 2', R3: 'Reading 3', W: 'Writing', S: 'Speaking' }

export function MocksTab({ say }: { say: (m: string, ok?: boolean) => void }) {
  const [steps, setSteps] = useState<string[]>([]), [mocks, setMocks] = useState<M[] | null>(null), [title, setTitle] = useState('')
  const [run, setRun] = useState<{ id: string; step: string; failed?: string } | null>(null), [confirmDel, setConfirmDel] = useState(''), [editId, setEditId] = useState(''), [editName, setEditName] = useState('')
  const [charting, setCharting] = useState('')
  const stopRef = useRef(false)
  const [imp, setImp] = useState(false), [impTitle, setImpTitle] = useState(''), [impText, setImpText] = useState(''), [impFile, setImpFile] = useState(''), [impBusy, setImpBusy] = useState(false), [impErrs, setImpErrs] = useState<string[]>([])
  const load = useCallback(() => get('/api/mock-admin').then((j) => { setSteps(j.steps); setMocks(j.mocks) }).catch((e) => say(e.message, false)), [say])
  useEffect(() => { void load(); return () => { stopRef.current = true } }, [load])

  async function create() {
    try { const j = await post('/api/mock-admin', { title }); setTitle(''); setMocks((x) => [j.mock, ...(x || [])]); say('Mock created. Press Build to generate it.') } catch (e) { say(e instanceof ApiError ? e.message : 'Could not create the mock.', false) }
  }
  async function readFile(f: File | undefined) {
    if (!f) return
    if (f.size > 1_500_000) { say('That file is too big. Keep it under 1.5 MB.', false); return }
    setImpText(await f.text()); setImpFile(f.name); setImpErrs([])
    if (!impTitle) setImpTitle(f.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 80))
  }
  async function template() {
    try {
      const r = await rawFetch('/api/mock-admin/template'); if (!r.ok) throw new Error()
      const a = document.createElement('a'); a.href = URL.createObjectURL(await r.blob()); a.download = 'mock-test-template.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
    } catch { say('Could not download the template.', false) }
  }
  async function doImport() {
    setImpBusy(true); setImpErrs([])
    try {
      const r = await rawFetch('/api/mock-admin/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: impTitle.trim(), text: impText }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok || !j.ok) { setImpErrs(Array.isArray(j.errors) && j.errors.length ? j.errors : [j.error || 'Could not import this file.']); return }
      setMocks((x) => [j.mock, ...(x || [])]); setImpText(''); setImpFile(''); setImpTitle(''); setImp(false)
      const f = j.found || {}
      say(`Imported: ${f.listening || 0} listening, ${f.reading || 0} reading, ${f.writing ? 'writing' : 'no writing'}, ${f.speaking ? 'speaking' : 'no speaking'}. Press Build to fill the rest and make the audio.`)
    } catch { say('Could not reach the server. Try again.', false) } finally { setImpBusy(false) }
  }
  /** Builds every missing part one after another. A part takes up to a couple of minutes (audio), so each one is a separate request. */
  async function build(m: M) {
    stopRef.current = false
    for (const st of steps) {
      if (m.done[st] || stopRef.current) continue
      setRun({ id: m.id, step: st })
      try {
        const j = await post(`/api/mock-admin/${m.id}/step`, { step: st })
        m = j.mock; setMocks((x) => (x || []).map((y) => (y.id === m.id ? m : y)))
      } catch (e) { setRun({ id: m.id, step: st, failed: e instanceof ApiError ? e.message : 'Failed' }); return }
    }
    setRun(null); say(stopRef.current ? 'Stopped.' : 'Mock test is ready for students.')
  }
  async function addChart(id: string) {
    setCharting(id)
    try { const j = await post(`/api/mock-admin/${id}/chart`); setMocks((x) => (x || []).map((y) => (y.id === id ? { ...y, ...j.mock } : y))); say('Chart added to Writing Task 1.') } catch (e) { say(e instanceof ApiError ? e.message : 'Could not add the chart.', false) } finally { setCharting('') }
  }
  async function newSpeaking(id: string) {
    setCharting(id)
    try { const j = await post(`/api/mock-admin/${id}/step`, { step: 'S' }); setMocks((x) => (x || []).map((y) => (y.id === id ? { ...y, ...j.mock } : y))); await load(); say('New speaking questions saved.') } catch (e) { say(e instanceof ApiError ? e.message : 'Could not make new questions.', false) } finally { setCharting('') }
  }
  async function change(id: string, body: { title?: string; enabled?: boolean }, okMsg?: string) {
    try { const j = await patch(`/api/mock-admin/${id}`, body); setMocks((x) => (x || []).map((y) => (y.id === id ? { ...y, ...j.mock } : y))); setEditId(''); if (okMsg) say(okMsg) } catch (e) { say(e instanceof ApiError ? e.message : 'Could not save.', false) }
  }
  async function remove(id: string) { try { await del(`/api/mock-admin/${id}`); setMocks((x) => (x || []).filter((y) => y.id !== id)); setConfirmDel('') } catch (e) { say(e instanceof ApiError ? e.message : 'Could not delete.', false) } }

  if (!mocks) return <Skeleton h={160} />
  return (
    <div className="stack-s">
      <div className="card stack-s">
        <h2 className="h2">Mock tests</h2>
        <p className="small muted">Students do not see a list. They press Start now and get a random mock they have not finished yet. When they have finished all of them, the round starts again. Each mock is built once here and then shared by all students, so students never wait for the AI. Building one makes about 10 AI calls and 4 audio files (roughly 30 to 40 MB of disk) and takes several minutes. Keep this page open while it builds. If a part fails, press Build again and it continues from that part.</p>
        <div className="row gap"><input className="input grow" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" maxLength={80} /><Btn kind="accent" onClick={create}>New mock</Btn></div>
      </div>
      <div className="card stack-s">
        <div className="row between"><h2 className="h2">Import a mock test</h2><Btn kind="ghost" size="sm" onClick={() => setImp((v) => !v)}>{imp ? 'Close' : 'Open'}</Btn></div>
        {!imp && <p className="small muted">Already have your own questions? Upload a text file (.txt or .json) or paste it here. Anything you leave out is written by the AI when you press Build.</p>}
        {imp && <>
          <p className="small muted">Use the template so the file is in the right shape. Your answers stay in the order you wrote them. Missing parts (and the Listening audio) are made when you press Build.</p>
          <div className="row gap wrap"><Btn kind="outline" size="sm" onClick={template}>Download template</Btn>
            <label className="btn outline sm" style={{ cursor: 'pointer' }}>Choose file<input type="file" accept=".txt,.json,text/plain,application/json" hidden onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = '' }} /></label>
            {impFile && <span className="small muted">{impFile}</span>}</div>
          <input className="input" value={impTitle} onChange={(e) => setImpTitle(e.target.value)} placeholder="Title (optional)" maxLength={80} aria-label="Imported mock title" />
          <textarea className="textarea" rows={9} value={impText} onChange={(e) => { setImpText(e.target.value); setImpErrs([]) }} placeholder="...or paste the mock test text here" aria-label="Mock test text" spellCheck={false} />
          {impErrs.length > 0 && <div className="err" role="alert"><b>Please fix this and try again:</b><ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{impErrs.map((x, i) => <li key={i}>{x}</li>)}</ul></div>}
          <Btn kind="accent" loading={impBusy} disabled={!impText.trim()} onClick={doImport}>Import</Btn>
        </>}
      </div>
      {mocks.length === 0 && <p className="small muted center">No mock tests yet.</p>}
      {mocks.map((m) => {
        const running = run?.id === m.id && !run.failed
        return (
          <div key={m.id} className="card stack-s">
            {editId === m.id
              ? <div className="row gap"><input className="input grow" value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={80} aria-label="Mock test name" autoFocus onKeyDown={(e) => { if (e.key === 'Enter') void change(m.id, { title: editName }, 'Renamed.') }} /><Btn kind="accent" size="sm" disabled={!editName.trim()} onClick={() => change(m.id, { title: editName }, 'Renamed.')}>Save</Btn><Btn kind="ghost" size="sm" onClick={() => setEditId('')}>Cancel</Btn></div>
              : <div className="row between gap"><b>{m.title}</b><span className={m.ready ? 'band-pill' : 'small muted'}>{m.ready ? 'Ready' : `${Object.keys(m.done).length}/${steps.length}`}</span></div>}
            {m.ready && <div className="row between gap small"><span className="muted">{m.enabled ? `In the student rotation. Finished by ${m.completedBy} student${m.completedBy === 1 ? '' : 's'}.` : 'Hidden from students.'}</span>
              <button type="button" role="switch" aria-checked={m.enabled} aria-label={`${m.enabled ? 'Hide' : 'Show'} ${m.title} for students`} className={`tgl ${m.enabled ? 'on' : ''}`} onClick={() => change(m.id, { enabled: !m.enabled })}><i /></button></div>}
            <div className="row gap" style={{ flexWrap: 'wrap' }}>{steps.map((st) => <span key={st} className={`chip ${m.done[st] ? 'on' : ''}`} style={run?.id === m.id && run.step === st && !run.failed ? { outline: '2px solid var(--accent)' } : undefined}>{NAMES[st] || st}</span>)}</div>
            {running && <p className="small" aria-live="polite">Building {NAMES[run!.step]}... (this can take a minute or two)</p>}
            {run?.id === m.id && run.failed && <div className="err" role="alert">{NAMES[run.step]} failed: {run.failed}</div>}
            {m.speakingCue && <p className="small muted">Speaking: {m.speakingCue}{m.speakingAt ? ` (updated ${new Date(m.speakingAt).toLocaleString()})` : ''}</p>}
            {!!m.sameSpeaking?.length && <div className="err" role="alert">Same speaking question as: {m.sameSpeaking.join(', ')}</div>}
            <div className="row gap">
              {editId !== m.id && <Btn kind="outline" size="sm" disabled={running} onClick={() => { setEditId(m.id); setEditName(m.title) }}>Rename</Btn>}
              {m.hasWriting && !running && <Btn kind="outline" size="sm" loading={charting === m.id} disabled={!!charting} onClick={() => addChart(m.id)}>{m.hasChart ? 'Redo chart' : 'Add chart'}</Btn>}
              {m.ready && !running && <Btn kind="outline" size="sm" disabled={!!charting} onClick={() => newSpeaking(m.id)}>{m.speakingAt ? '✓ Redo speaking' : 'New speaking'}</Btn>}
              {!m.ready && !running && <Btn kind="accent" onClick={() => build(m)}>{Object.keys(m.done).length ? 'Continue building' : 'Build'}</Btn>}
              {running && <Btn kind="outline" onClick={() => { stopRef.current = true }}>Stop after this part</Btn>}
              {confirmDel === m.id ? <><Btn kind="danger" onClick={() => remove(m.id)}>Delete for real</Btn><Btn kind="ghost" onClick={() => setConfirmDel('')}>Cancel</Btn></> : <Btn kind="ghost" disabled={running} onClick={() => setConfirmDel(m.id)}>Delete</Btn>}
            </div>
          </div>
        )
      })}
    </div>
  )
}
