import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { tick } from '../lib/haptics'

export type Edit = (fn: (value: string, start: number, end: number) => { value: string; caret: number }) => void
type Mode = 'off' | 'shift' | 'caps'
const ROWS = ['1234567890', ',.?!\'":;()', 'qwertyuiop', 'asdfghjkl-', 'zxcvbnm']

/** Built-in QWERTY used by Exam Mode. It edits the textarea itself, so the phone's own keyboard (and its suggestions) never opens. */
export function ExamKeyboard({ edit, move }: { edit: Edit; move: (d: -1 | 1) => void }) {
  const [mode, setMode] = useState<Mode>('off')
  const rep = useRef<{ t?: number; i?: number }>({})
  const stopRepeat = () => { clearTimeout(rep.current.t); clearInterval(rep.current.i) }
  useEffect(() => stopRepeat, [])

  const insert = (s: string) => edit((v, a, b) => ({ value: v.slice(0, a) + s + v.slice(b), caret: a + s.length }))
  const back = () => edit((v, a, b) => (a !== b ? { value: v.slice(0, a) + v.slice(b), caret: a } : a > 0 ? { value: v.slice(0, a - 1) + v.slice(a), caret: a - 1 } : { value: v, caret: a }))
  const press = (k: string) => { tick(); const ch = /[a-z]/.test(k) && mode !== 'off' ? k.toUpperCase() : k; insert(ch); if (mode === 'shift') setMode('off') }
  const hold = (fn: () => void) => (e: React.PointerEvent) => {
    e.preventDefault(); tick(); fn(); stopRepeat()
    rep.current.t = window.setTimeout(() => { rep.current.i = window.setInterval(fn, 55) }, 380) // long-press repeats
  }
  const key = (label: string, onDown: (e: React.PointerEvent) => void, cls = '', aria?: string) => (
    <button type="button" key={label + cls} className={`key ${cls}`} aria-label={aria || label} onPointerDown={onDown} onPointerUp={stopRepeat} onPointerLeave={stopRepeat} onPointerCancel={stopRepeat} onContextMenu={(e) => e.preventDefault()} tabIndex={-1}>{label}</button>
  )
  const letter = (k: string) => key(/[a-z]/.test(k) && mode !== 'off' ? k.toUpperCase() : k, (e) => { e.preventDefault(); press(k) })
  // portal to <body>: a transformed ancestor (page animation) would otherwise break position:fixed
  return createPortal(
    <div className="kb" role="group" aria-label="Exam keyboard" onPointerDown={(e) => e.preventDefault()}>
      {ROWS.slice(0, 4).map((r) => <div className="kb-row" key={r}>{[...r].map(letter)}</div>)}
      <div className="kb-row">
        {key('⇧', (e) => { e.preventDefault(); tick(); setMode((m) => (m === 'off' ? 'shift' : m === 'shift' ? 'caps' : 'off')) }, `wide ${mode !== 'off' ? 'on' : ''}`, mode === 'caps' ? 'Caps lock on' : 'Shift')}
        {[...ROWS[4]].map(letter)}
        {key('⌫', hold(back), 'wide', 'Backspace (hold to repeat)')}
      </div>
      <div className="kb-row">
        {key('◀', hold(() => move(-1)), 'wide', 'Move cursor left')}
        {key('space', (e) => { e.preventDefault(); press(' ') }, 'space', 'Space')}
        {key('▶', hold(() => move(1)), 'wide', 'Move cursor right')}
        {key('↵', (e) => { e.preventDefault(); press('\n') }, 'wide', 'New line')}
      </div>
    </div>,
    document.body,
  )
}
