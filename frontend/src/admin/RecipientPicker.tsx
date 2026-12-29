import { KeyboardEvent, useEffect, useRef, useState } from 'react'
import { get } from '../lib/api'

type Hit = { username: string; status?: string; plan?: string }
const MAX = 50

/** Pick people for a message: type to search, tap a result, and each person becomes a tag you can remove. */
export function RecipientPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState(''), [hits, setHits] = useState<Hit[]>([]), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [hi, setHi] = useState(0), [note, setNote] = useState('')
  const shown = hits.filter((h) => !value.includes(h.username))
  const box = useRef<HTMLDivElement>(null), inp = useRef<HTMLInputElement>(null), seq = useRef(0)

  // search the real user list (debounced); people already picked are left out
  useEffect(() => {
    const term = q.trim().toLowerCase()
    if (!open && !term) return
    const id = ++seq.current
    setBusy(true)
    const t = setTimeout(async () => {
      try {
        const j = await get<{ users: Hit[] }>(`/api/admin/users?limit=12&offset=0&q=${encodeURIComponent(term)}`)
        if (id !== seq.current) return
        setHits(j.users.filter((u) => !value.includes(u.username)).slice(0, 8)); setHi(0)
      } catch { if (id === seq.current) setHits([]) } finally { if (id === seq.current) setBusy(false) }
    }, term ? 200 : 0)
    return () => clearTimeout(t)
  }, [q, open, value])

  useEffect(() => {
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', away); return () => document.removeEventListener('mousedown', away)
  }, [])

  function add(name: string) {
    const u = name.trim().toLowerCase()
    if (!u) return
    if (value.includes(u)) { setNote(`${u} is already added.`); return }
    if (value.length >= MAX) { setNote(`You can pick up to ${MAX} people.`); return }
    onChange([...value, u]); setQ(''); setNote(''); setHi(0); inp.current?.focus()
  }
  function enter() {
    const term = q.trim().toLowerCase()
    const exact = shown.find((h) => h.username === term)
    const pick = exact || (shown.length ? shown[Math.min(hi, shown.length - 1)] : null)
    if (pick) add(pick.username)
    else if (term) setNote(busy ? 'Searching…' : `No user named “${term}”.`)
  }
  function key(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((i) => Math.min(i + 1, Math.max(0, shown.length - 1))) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((i) => Math.max(0, i - 1)) }
    else if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); enter() }
    else if (e.key === 'Escape') setOpen(false)
    else if (e.key === 'Backspace' && !q && value.length) onChange(value.slice(0, -1))
  }

  return (
    <div className="rp" ref={box}>
      <div className="rp-wrap">
      <div className={`rp-field ${open ? 'focus' : ''}`} onClick={() => inp.current?.focus()}>
        {value.length === 0 && !q && <span className="rp-all">Everyone</span>}
        {value.map((u) => (
          <span key={u} className="rp-tag">@{u}<button type="button" aria-label={`Remove ${u}`} onClick={(e) => { e.stopPropagation(); onChange(value.filter((x) => x !== u)) }}>×</button></span>
        ))}
        <input ref={inp} className="rp-in" value={q} role="combobox" aria-expanded={open} aria-controls="rp-list" aria-label="Add people by username" placeholder={value.length ? 'Add another person…' : 'Search a username to pick people'} autoComplete="off" spellCheck={false}
          onChange={(e) => { setQ(e.target.value); setNote(''); setOpen(true) }} onFocus={() => setOpen(true)} onKeyDown={key} />
      </div>
      {open && (
        <ul className="rp-list" id="rp-list" role="listbox">
          {busy && shown.length === 0 ? <li className="rp-empty">Searching…</li>
            : shown.length === 0 ? <li className="rp-empty">{q.trim() ? `No user named “${q.trim()}”.` : 'No more people to add.'}</li>
            : shown.map((h, i) => (
              <li key={h.username} role="option" aria-selected={i === hi} className={i === hi ? 'on' : ''} onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); add(h.username) }}>
                <b>@{h.username}</b>{h.status && h.status !== 'active' && <span className="tiny muted">{h.status}</span>}
              </li>
            ))}
        </ul>
      )}
      </div>
      <p className={`tiny ${note ? 'rp-note' : 'muted'}`} role="status">{note || (value.length ? `Sending to ${value.length} ${value.length === 1 ? 'person' : 'people'}. Tap × to remove someone.` : 'Sending to everyone. Pick people above to send to only them.')}</p>
    </div>
  )
}
