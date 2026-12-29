import { useCallback, useEffect, useRef, useState } from 'react'
import { get, post, del, ApiError } from '../lib/api'
import { Btn, Skeleton } from '../ui/kit'

type Item = { id: string; kind: 'reading' | 'listening' | 'writing'; title: string; topic: string; context: string; level: number; task: number; created: number; bytes: number; served: number; completedBy: number; hasVisual?: boolean }
type Data = { items: Item[]; contexts: Record<string, string>; topics: string[]; max: number }
const KINDS = [['reading', 'Reading'], ['listening', 'Listening'], ['writing', 'Writing topics']] as const
type Kind = (typeof KINDS)[number][0]
const mb = (b: number) => (b / 1048576).toFixed(1)

export function BankTab({ say }: { say: (m: string, ok?: boolean) => void }) {
  const [d, setD] = useState<Data | null>(null), [kind, setKind] = useState<Kind>('reading')
  const [topic, setTopic] = useState(''), [ctx, setCtx] = useState(''), [level, setLevel] = useState(''), [task, setTask] = useState(''), [count, setCount] = useState(3), [chart, setChart] = useState('yes'), [addRun, setAddRun] = useState<{ n: number; of: number } | null>(null), [addBusy, setAddBusy] = useState('')
  const [run, setRun] = useState<{ n: number; of: number; set?: number; level?: number; err?: string } | null>(null), [confirm, setConfirm] = useState('')
  const stop = useRef(false)
  const load = useCallback(() => get('/api/bank-admin').then(setD).catch((e) => say(e.message, false)), [say])
  useEffect(() => { void load(); return () => { stop.current = true } }, [load])

  async function build() {
    stop.current = false
    const all = kind === 'listening' && level === 'all' // one set = Level 1, 2, 3 and 4 on the same situation = exactly 4 exercises
    const total = all ? count * 4 : count
    // the same situation for the four levels of a set: the one picked, otherwise the least stocked (so repeated sets spread out)
    const stock: Record<string, number> = {}
    for (const k of Object.keys(d?.contexts || {})) stock[k] = 0
    for (const i of d?.items || []) if (i.kind === 'listening' && i.context in stock) stock[i.context]++
    let made = 0, n = 0
    for (let set = 1; set <= (all ? count : total); set++) {
      if (stop.current) break
      const setCtx = ctx || Object.keys(stock).sort((a, b) => stock[a] - stock[b])[0]
      for (const lv of all ? [1, 2, 3, 4] : [0]) {
        n++; setRun({ n, of: total, set: all ? set : undefined, level: all ? lv : undefined })
        try {
          const body: Record<string, unknown> = { kind }
          if (kind === 'reading' && topic) body.topic = topic
          if (kind === 'listening') { if (all) { body.context = setCtx; body.level = lv } else { if (ctx) body.context = ctx; if (level) body.level = Number(level) } }
          if (kind === 'writing' && task) body.task = Number(task)
          if (kind === 'writing' && task !== '2') body.visual = chart === 'yes'
          const j = await post('/api/bank-admin/build', body)
          made++; if (all && setCtx in stock) stock[setCtx]++; setD((x) => (x ? { ...x, items: [j.item, ...x.items] } : x))
        } catch (e) { setRun({ n, of: total, err: (e instanceof ApiError ? e.message : 'Failed') + (all ? ` (set ${set}, level ${lv}; the set has ${(n - 1) % 4} of 4 exercises)` : '') }); if (made) say(`${made} built before the error.`); return }
        if (stop.current && !all) break // in All levels mode a set is always finished, so no set is left half built
      }
      if (!all && stop.current) break
    }
    setRun(null); say(made ? `${made} ready for students.` : 'Stopped.')
  }
  const needChart = (d?.items || []).filter((i) => i.kind === 'writing' && i.task === 1 && !i.hasVisual)
  async function addChart(id: string, quiet = false) {
    setAddBusy(id)
    try { const j = await post(`/api/bank-admin/${id}/visual`, {}); setD((x) => (x ? { ...x, items: x.items.map((i) => (i.id === id ? j.item : i)) } : x)); if (!quiet) say('Chart added.'); return true }
    catch (e) { say(e instanceof ApiError ? e.message : 'Could not add the chart.', false); return false } finally { setAddBusy('') }
  }
  async function addAll() {
    stop.current = false
    const ids = needChart.map((i) => i.id); let done = 0
    for (let k = 0; k < ids.length; k++) {
      if (stop.current) break
      setAddRun({ n: k + 1, of: ids.length })
      if (await addChart(ids[k], true)) done++
    }
    setAddRun(null); say(done ? `${done} topic${done === 1 ? '' : 's'} now have a chart.` : 'No chart was added.', done > 0)
  }
  async function remove(id: string) {
    try { await del(`/api/bank-admin/${id}`); setD((x) => (x ? { ...x, items: x.items.filter((i) => i.id !== id) } : x)); setConfirm('') } catch (e) { say(e instanceof ApiError ? e.message : 'Could not delete.', false) }
  }
  if (!d) return <Skeleton h={180} />
  const by = (k: Kind) => d.items.filter((i) => i.kind === k)
  const bytes = d.items.reduce((a, i) => a + i.bytes, 0)
  const running = !!run && !run.err
  const meta = (i: Item) => i.kind === 'reading' ? i.topic : i.kind === 'listening' ? `${d.contexts[i.context] || i.context} · level ${i.level} · ${mb(i.bytes)} MB` : `Task ${i.task}${i.topic ? ' · ' + i.topic : ''}${i.task === 1 ? (i.hasVisual ? ' · chart ✓' : ' · no chart') : ''}`
  return (
    <div className="stack-s">
      <div className="card stack-s">
        <h2 className="h2">Content bank</h2>
        <p className="small muted">Build Reading passages, Listening exercises (with audio) and Writing topics ahead of time. Students get a random one they have not finished yet, instantly,, with no AI wait. If a student asks for a custom subject, has already seen everything in stock, or nothing is stocked yet, the AI makes a fresh one on the spot, exactly as before.</p>
        {bytes > 0 && <p className="tiny muted">Audio on disk: {mb(bytes)} MB (about {by('listening').length ? mb(bytes / by('listening').length) : 0} MB per Listening exercise). Check your hosting disk before building many.</p>}
      </div>

      <div className="card stack-s">
        <h2 className="h2">Build ahead</h2>
        <div className="seg" style={{ gridTemplateColumns: 'repeat(3,1fr)' }}>{KINDS.map(([k, l]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)} disabled={running}>{l} ({by(k).length})</button>)}</div>
        {kind === 'reading' && <select className="input" value={topic} onChange={(e) => setTopic(e.target.value)} disabled={running} aria-label="Reading topic"><option value="">Any topic (fills the emptiest shelf)</option>{d.topics.map((t) => <option key={t} value={t}>{t}</option>)}</select>}
        {kind === 'listening' && <div className="grid2">
          <select className="input" value={ctx} onChange={(e) => setCtx(e.target.value)} disabled={running} aria-label="Listening situation"><option value="">Any situation</option>{Object.entries(d.contexts).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select className="input" value={level} onChange={(e) => setLevel(e.target.value)} disabled={running} aria-label="Listening level"><option value="">Any level</option><option value="all">All levels (4 per set)</option>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>Level {n}</option>)}</select></div>}
        {kind === 'writing' && <select className="input" value={task} onChange={(e) => setTask(e.target.value)} disabled={running} aria-label="Writing task"><option value="">Any task (balances Task 1 and Task 2)</option><option value="1">Task 1 (data description)</option><option value="2">Task 2 (essay)</option></select>}
        {kind === 'writing' && task !== '2' && <label className="row between gap small"><span><b>Make a chart or diagram for Task 1?</b><span className="tiny muted" style={{ display: 'block' }}>Yes: bar, line, pie, table, process or map picture drawn from the data. No: text description only.</span></span>
          <select className="input" style={{ width: 90 }} value={chart} onChange={(e) => setChart(e.target.value)} disabled={running} aria-label="Make a chart or diagram"><option value="yes">Yes</option><option value="no">No</option></select></label>}
        <div className="row gap"><label className="small" htmlFor="bank-count">{kind === 'listening' && level === 'all' ? 'How many sets' : 'How many'}</label>
          <select id="bank-count" className="input" style={{ width: 90 }} value={count} onChange={(e) => setCount(Number(e.target.value))} disabled={running}>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}</select>
          {!running ? <Btn kind="accent" onClick={build}>Build</Btn> : <Btn kind="outline" onClick={() => { stop.current = true }}>{kind === 'listening' && level === 'all' ? 'Stop after this set' : 'Stop after this one'}</Btn>}</div>
        {kind === 'listening' && level === 'all' && <p className="small" role="note"><b>{count} set{count === 1 ? '' : 's'} = {count * 4} exercises</b>: each set makes Level 1, 2, 3 and 4 on one situation, each with its own audio.</p>}
        {kind === 'listening' && <p className="tiny muted">Each Listening exercise takes about 1 to 3 minutes (it makes the audio) and a few AI calls. Reading and Writing topics take a few seconds each.</p>}
        {running && <p className="small" aria-live="polite">Building {run!.n} of {run!.of}{run!.set ? ` (set ${run!.set}, level ${run!.level})` : ''}...</p>}
        {run?.err && <div className="err" role="alert">Stopped at {run.n} of {run.of}: {run.err}</div>}
      </div>

      {KINDS.filter(([k]) => k === kind).map(([k, l]) => (
        <div key={k} className="card stack-s">
          <div className="row between"><h2 className="h2">{l} in stock</h2><span className="tag">{by(k).length}</span></div>
          {k === 'writing' && needChart.length > 0 && <div className="card soft stack-s"><p className="small"><b>{needChart.length} Task 1 topic{needChart.length === 1 ? '' : 's'} built without a chart.</b> Add charts so students see the picture too (one quick AI request each; the question and numbers stay the same).</p>
            {addRun ? <div className="row gap"><span className="small" aria-live="polite">Adding chart {addRun.n} of {addRun.of}...</span><Btn kind="outline" size="sm" onClick={() => { stop.current = true }}>Stop</Btn></div> : <Btn kind="accent" size="sm" onClick={addAll} disabled={running || !!addBusy}>Add charts to all {needChart.length}</Btn>}</div>}
          {by(k).length === 0 && <p className="small muted">Nothing yet. Students get a fresh AI-made one each time.</p>}
          {by(k).map((i) => (
            <div key={i.id} className="row gap card flat">
              <div className="grow"><b className="small">{i.title.length > 110 ? i.title.slice(0, 110) + '...' : i.title}</b><div className="tiny muted">{meta(i)} · given to students {i.served}× · finished by {i.completedBy}</div></div>
              {i.kind === 'writing' && i.task === 1 && !i.hasVisual && <Btn kind="outline" size="sm" loading={addBusy === i.id} disabled={running || !!addRun || (!!addBusy && addBusy !== i.id)} onClick={() => addChart(i.id)}>Add chart</Btn>}
              {confirm === i.id ? <><Btn kind="danger" size="sm" onClick={() => remove(i.id)}>Delete</Btn><Btn kind="ghost" size="sm" onClick={() => setConfirm('')}>No</Btn></> : <Btn kind="ghost" size="sm" onClick={() => setConfirm(i.id)} disabled={running}>Remove</Btn>}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
