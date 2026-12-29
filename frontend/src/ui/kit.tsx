import { createPortal } from 'react-dom'
import { ReactNode, useEffect, useRef, useState, ButtonHTMLAttributes } from 'react'
import { Icon } from './Icon'
import { tick } from '../lib/haptics'
import { playCheer } from '../lib/chime'

/** Adds a touch ripple + tiny haptic to any element that has the .btn or .tap class (one global listener, no per-button cost). */
export function useGlobalRipple() {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const el = (e.target as HTMLElement)?.closest?.('.btn,.tap,.block-card,.chip') as HTMLElement | null
      if (!el || (el as HTMLButtonElement).disabled) return
      if (el.closest('.nav')) { tick(6); return }
      const r = el.getBoundingClientRect(), size = Math.max(r.width, r.height)
      const s = document.createElement('span'); s.className = 'ripple'
      s.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative'
      el.style.overflow = 'hidden'; el.appendChild(s); setTimeout(() => s.remove(), 600); tick(6)
    }
    document.addEventListener('pointerdown', on, { passive: true })
    return () => document.removeEventListener('pointerdown', on)
  }, [])
}

export function Ring({ value, size = 84, stroke = 9, color = 'var(--primary-2)', children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, value))
  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--soft)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)' }} />
      </svg>
      <div className="lbl">{children}</div>
    </div>
  )
}

export function Skeleton({ h = 18, w = '100%', r }: { h?: number; w?: number | string; r?: number }) {
  return <div className="skeleton" style={{ height: h, width: w, borderRadius: r }} />
}
export function SkeletonCards({ n = 3 }: { n?: number }) {
  return <div className="stack" aria-busy="true">{Array.from({ length: n }, (_, i) => <div key={i} className="card"><Skeleton h={16} w="45%" /><div style={{ height: 10 }} /><Skeleton h={12} /><div style={{ height: 8 }} /><Skeleton h={12} w="80%" /></div>)}</div>
}

export function Btn({ kind = 'primary', size, block, loading, children, ...p }: { kind?: 'primary' | 'accent' | 'outline' | 'ghost' | 'danger'; size?: 'sm' | 'lg'; block?: boolean; loading?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button {...p} disabled={p.disabled || loading} className={`btn ${kind} ${size || ''} ${block ? 'block' : ''} ${p.className || ''}`}>
      {loading && <span className="spinner sm" style={{ borderTopColor: 'currentColor', borderColor: 'rgba(255,255,255,.3)' }} />}{children}
    </button>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="scrim" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        {title && <div className="row between" style={{ marginBottom: 10 }}><h3 className="h2">{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close"><Icon n="x" /></button></div>}
        {children}
      </div>
    </div>,
    document.body,
  )
}

const COLORS = ['#2f6bff', '#ff7a1a', '#10a06a', '#ffd23f', '#e5484d', '#8b5cf6']
export function Confetti({ onDone }: { onDone: () => void }) {
  const pieces = useRef(Array.from({ length: 46 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 0.5, c: COLORS[i % COLORS.length], rot: Math.random() * 360 }))).current
  useEffect(() => { const t = setTimeout(onDone, 2800); return () => clearTimeout(t) }, [onDone])
  return <div className="confetti" aria-hidden="true">{pieces.map((p, i) => <i key={i} style={{ left: `${p.left}%`, background: p.c, animationDelay: `${p.delay}s`, transform: `rotate(${p.rot}deg)` }} />)}</div>
}

/** Celebration overlay: confetti + a friendly card. */
export function Celebrate({ show, title, text, onClose }: { show: boolean; title: string; text: string; onClose: () => void }) {
  if (!show) return null
  return (
    <>
      <Confetti onDone={onClose} />
      <div className="celebrate" onClick={onClose} role="alert">
        <div style={{ fontSize: '2.6rem' }}>🎉</div><div className="h2" style={{ marginTop: 4 }}>{title}</div><p className="muted small" style={{ marginTop: 4 }}>{text}</p>
      </div>
    </>
  )
}

export function useCelebration() {
  const [c, setC] = useState<{ title: string; text: string } | null>(null)
  return { c, fire: (title: string, text: string) => { playCheer(); setC({ title, text }) }, clear: () => setC(null) }
}

export function Empty({ icon = '🌱', title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) {
  return <div className="soon"><div style={{ fontSize: '2.2rem' }}>{icon}</div><p className="h3" style={{ marginTop: 6 }}>{title}</p>{text && <p className="muted small" style={{ marginTop: 4 }}>{text}</p>}{action && <div style={{ marginTop: 12 }}>{action}</div>}</div>
}
