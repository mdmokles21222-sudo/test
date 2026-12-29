const WORDS = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong']
const COLORS = ['#e5484d', '#e5484d', '#d98e00', '#2563eb', '#10a06a']
const COMMON = /^(123456|12345678|password|qwerty|111111|abc123|iloveyou|bangladesh)\d*$/i

/** A local hint only: the password is never sent anywhere for this, and the server rules are unchanged. */
export function strength(p: string) {
  if (!p) return 0
  if (COMMON.test(p) || /^(.)\1+$/.test(p)) return 0
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length
  if (p.length < 6) return 0
  if (p.length < 8) return 1
  return Math.min(4, 1 + (kinds >= 2 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (p.length >= 12 ? 1 : 0))
}

export function PasswordMeter({ value }: { value: string }) {
  if (!value) return null
  const s = strength(value)
  return (
    <div className="strength" role="status">
      <div className="segs" aria-hidden="true">{[1, 2, 3, 4].map((i) => <i key={i} style={s >= i || (i === 1 && s === 0) ? { background: COLORS[s] } : undefined} />)}</div>
      <span className="tiny muted">Password strength: <b>{WORDS[s]}</b>{s < 3 ? '. Use 12 or more characters with numbers or symbols.' : ''}</span>
    </div>
  )
}
