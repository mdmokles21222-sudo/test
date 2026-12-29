import { useTimer } from '../lib/useTimer'
import { fmtClock } from '../lib/plan'
import { Icon } from './Icon'

/** A focus timer on one task of the day. The student still decides when the task is done. */
export function TaskTimer({ id, minutes, name, onDone }: { id: string; minutes: number; name: string; onDone: () => void }) {
  const t = useTimer(`fluently_timer:${id}`)
  if (t.finished) return <div className="ttimer" role="status"><b>Time is up</b><button type="button" className="chip on" onClick={() => { t.stop(); onDone() }}>Mark done</button><button type="button" className="chip" onClick={t.stop}>Close</button></div>
  if (t.running) return <div className="ttimer"><b role="timer">{fmtClock(t.left)}</b><button type="button" className="chip" onClick={t.stop}>Stop timer</button></div>
  return <div className="ttimer"><button type="button" className="chip" onClick={() => t.start(minutes * 60)} aria-label={`Start ${minutes} minute timer for ${name}`}><Icon n="play" size={13} /> Start timer</button></div>
}
