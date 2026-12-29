import { CSSProperties, useEffect, useRef, useState } from 'react'
import { Icon } from './Icon'

// The "slide show" feel of the index page. Everything stops for people who ask for reduced motion.
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Speech bubbles and sound bars drifting up behind the hero. Draws only while it is on screen. */
export function Sky() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current, g = c?.getContext('2d')
    if (!c || !g || calm()) return
    let raf = 0, last = 0, w = 0, h = 0, seen = true
    const bits = Array.from({ length: 16 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 8 + Math.random() * 14, v: 0.012 + Math.random() * 0.02, bar: i % 2 === 0 }))
    const size = () => { const r = c.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); w = r.width; h = r.height; c.width = w * k; c.height = h * k; g.setTransform(k, 0, 0, k, 0, 0) }
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw)
      if (!seen || document.hidden || t - last < 33) return
      const dt = Math.min(0.1, (t - last) / 1000); last = t
      g.clearRect(0, 0, w, h)
      for (const b of bits) {
        b.y -= b.v * dt; if (b.y < -0.1) { b.y = 1.1; b.x = Math.random() }
        const x = b.x * w, y = b.y * h
        g.fillStyle = g.strokeStyle = b.bar ? 'rgba(251,191,36,.3)' : 'rgba(255,255,255,.14)'
        if (b.bar) for (let i = 0; i < 4; i++) { const bh = b.s * (0.5 + 0.5 * Math.abs(Math.sin(t / 420 + i + b.s))); g.fillRect(x + i * 6, y - bh / 2, 3, bh) }
        else { g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, b.s, b.s * 0.7, 0, 0, Math.PI * 2); g.moveTo(x - b.s * 0.4, y + b.s * 0.62); g.lineTo(x - b.s * 0.8, y + b.s * 1.1); g.stroke() }
      }
    }
    size(); window.addEventListener('resize', size)
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting }); io.observe(c)
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); io.disconnect(); window.removeEventListener('resize', size) }
  }, [])
  return <canvas ref={ref} className="sky" aria-hidden="true" />
}

/** A word that types itself, changing every few seconds. */
export function Typed({ words }: { words: string[] }) {
  const [i, setI] = useState(0), [n, setN] = useState(words[0].length), [back, setBack] = useState(false)
  useEffect(() => {
    if (calm()) return
    const w = words[i], full = !back && n === w.length
    const t = window.setTimeout(() => {
      if (full) setBack(true)
      else if (back && n === 0) { setBack(false); setI((i + 1) % words.length) }
      else setN(n + (back ? -1 : 1))
    }, full ? 2200 : back ? 45 : 90)
    return () => clearTimeout(t)
  }, [i, n, back, words])
  return <><span className="sr">{words[0]}</span><mark aria-hidden="true">{words[i].slice(0, n)}<span className="caret" /></mark></>
}

const ITEMS = [['Speaking', 'mic'], ['Writing', 'pen'], ['Reading', 'book'], ['Listening', 'headphones']] as const
export type Skill = (typeof ITEMS)[number][0]

/** The four skills on a ring. The chosen one comes to the front; it turns by itself until the visitor picks one. */
export function Orbit({ value, onPick }: { value: Skill; onPick: (s: Skill) => void }) {
  const at = ITEMS.findIndex(([n]) => n === value)
  const turns = useRef(0), prev = useRef(at), [auto, setAuto] = useState(() => !calm())
  let d = at - prev.current; if (d > 2) d -= 4; if (d < -2) d += 4
  turns.current += d; prev.current = at // always the shortest way round
  useEffect(() => {
    if (!auto) return
    const t = window.setTimeout(() => onPick(ITEMS[(at + 1) % 4][0]), 4200)
    return () => clearTimeout(t)
  }, [auto, at, onPick])
  return (
    <div className="orbit" role="group" aria-label="Skill examples">
      <div className="orbit-ring" aria-hidden="true" />
      {ITEMS.map(([name, ic], k) => {
        const a = ((k - turns.current) * Math.PI) / 2, depth = (Math.cos(a) + 1) / 2
        const style: CSSProperties = { transform: `translate(-50%,-50%) translate(calc(var(--orb) * ${Math.sin(a).toFixed(3)}), ${(Math.cos(a) * 34).toFixed(1)}px) scale(${(0.68 + depth * 0.42).toFixed(2)})`, opacity: 0.45 + depth * 0.55, zIndex: Math.round(depth * 10) }
        return <button key={name} type="button" className={value === name ? 'on' : ''} aria-pressed={value === name} style={style} onClick={() => { setAuto(false); onPick(name) }}><Icon n={ic} size={26} /><span>{name}</span></button>
      })}
    </div>
  )
}

/** Progress line, a dot for each part of the page, previous/next and arrow-key friendly buttons. */
export function SlideRail({ parts }: { parts: [string, string][] }) {
  const [at, setAt] = useState(0), [pct, setPct] = useState(0)
  useEffect(() => {
    const on = () => {
      let i = 0
      parts.forEach(([id], k) => { const e = document.getElementById(id); if (e && e.getBoundingClientRect().top < innerHeight * 0.45) i = k })
      const max = document.documentElement.scrollHeight - innerHeight
      const end = max > 0 && scrollY >= max - 4
      setAt(end ? parts.length - 1 : i); setPct(max > 0 ? Math.min(1, scrollY / max) : 0)
    }
    on(); addEventListener('scroll', on, { passive: true }); addEventListener('resize', on)
    return () => { removeEventListener('scroll', on); removeEventListener('resize', on) }
  }, [parts])
  const go = (k: number) => document.getElementById(parts[Math.max(0, Math.min(parts.length - 1, k))][0])?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' })
  return (
    <>
      <div className="slide-bar" aria-hidden="true"><i style={{ transform: `scaleX(${pct})` }} /></div>
      <nav className="slide-rail" aria-label="Page parts">{parts.map(([id, label], k) => <button key={id} type="button" className={at === k ? 'on' : ''} aria-current={at === k ? 'true' : undefined} aria-label={label} onClick={() => go(k)}><span>{label}</span></button>)}</nav>
      <div className="slide-nav">
        <button type="button" onClick={() => go(at - 1)} disabled={at === 0} aria-label="Previous part"><Icon n="left" size={18} /></button>
        <b>{String(at + 1).padStart(2, '0')} / {String(parts.length).padStart(2, '0')}</b>
        <button type="button" onClick={() => go(at + 1)} disabled={at === parts.length - 1} aria-label="Next part"><Icon n="right" size={18} /></button>
      </div>
    </>
  )
}

/** Cards rise in as they appear; with a mouse they also tilt and catch a light. One set of listeners for the whole page. */
export function useStage(root: React.RefObject<HTMLDivElement>, again: unknown) {
  useEffect(() => {
    const el = root.current
    if (!el || calm() || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: 0.12 })
    el.querySelectorAll('.bento article, .price-row, .sec > h2, .dania, .try, .month-panel, .faq details, .cta-x').forEach((x, i) => {
      if (x.classList.contains('in')) return // a re-run must pick up the ones still hidden
      x.classList.add('rise'); (x as HTMLElement).style.setProperty('--d', `${(i % 4) * 70}ms`); io.observe(x)
    })
    return () => io.disconnect()
  }, [root, again])
  useEffect(() => {
    const el = root.current
    if (!el || calm() || !window.matchMedia('(pointer: fine)').matches) return
    let held: HTMLElement | null = null
    const drop = () => { held?.style.removeProperty('--rx'); held?.style.removeProperty('--ry'); held = null }
    const move = (e: PointerEvent) => {
      const card = (e.target as HTMLElement).closest<HTMLElement>('.bento article, .price-row, .studio')
      if (card !== held) drop()
      if (!card) return
      held = card
      const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
      card.style.setProperty('--mx', `${x * 100}%`); card.style.setProperty('--my', `${y * 100}%`)
      card.style.setProperty('--rx', `${(0.5 - y) * 6}deg`); card.style.setProperty('--ry', `${(x - 0.5) * 6}deg`)
    }
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', drop)
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', drop) }
  }, [root])
}
