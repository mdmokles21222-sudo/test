// A short, friendly two-note "ding-dong" made with the Web Audio API (no audio file, nothing to download).
// Browsers only allow sound after the person has touched the page once, so unlockAudio() runs on the first tap.

const KEY = 'fluently_sound'
let ctx: AudioContext | null = null
let unlocked = false

export const soundOn = () => { try { return localStorage.getItem(KEY) !== '0' } catch { return true } }
export const setSoundOn = (v: boolean) => { try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* ignore */ } }

function getCtx(): AudioContext | null {
  try {
    if (!ctx) { const C = window.AudioContext || (window as any).webkitAudioContext; if (!C) return null; ctx = new C() }
    return ctx
  } catch { return null }
}

/** Call from the first user gesture. Safe to call many times. */
export function unlockAudio() {
  const c = getCtx(); if (!c) return
  if (c.state === 'suspended') c.resume().then(() => { unlocked = true }).catch(() => undefined)
  else unlocked = true
}

/** Counter for tests: how many times the chime was triggered. */
declare global { interface Window { __chimes?: number } }

function note(c: AudioContext, freq: number, start: number, dur: number, gain: number) {
  const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain()
  o1.type = 'sine'; o1.frequency.value = freq
  o2.type = 'triangle'; o2.frequency.value = freq * 2.01 // a little overtone makes it sound like a bell
  const g2 = c.createGain(); g2.gain.value = 0.18
  g.gain.setValueAtTime(0.0001, start)
  g.gain.exponentialRampToValueAtTime(gain, start + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur)
  o1.connect(g); o2.connect(g2); g2.connect(g); g.connect(c.destination)
  o1.start(start); o2.start(start); o1.stop(start + dur + 0.05); o2.stop(start + dur + 0.05)
}

/** Plays the message chime (and a short vibration on phones). Returns false if the browser blocked the sound. */
export function playChime(force = false): boolean {
  if (!force && !soundOn()) return false
  window.__chimes = (window.__chimes || 0) + 1
  try { navigator.vibrate?.([90, 60, 90]) } catch { /* not supported */ }
  const c = getCtx(); if (!c) return false
  if (c.state === 'suspended') c.resume().catch(() => undefined)
  if (c.state !== 'running' && !unlocked) return false
  const t = c.currentTime + 0.02
  note(c, 880, t, 0.55, 0.22)          // A5
  note(c, 1318.5, t + 0.17, 0.85, 0.2) // E6, a little higher: friendly "ding-dong"
  return true
}

declare global { interface Window { __cheers?: number } }

/** A short, happy "you did it" fanfare: a quick rising arpeggio, a bright top note and a little sparkle. Follows the same sound setting. */
export function playCheer(force = false): boolean {
  if (!force && !soundOn()) return false
  window.__cheers = (window.__cheers || 0) + 1
  try { navigator.vibrate?.([40, 40, 40, 40, 120]) } catch { /* not supported */ }
  const c = getCtx(); if (!c) return false
  if (c.state === 'suspended') c.resume().catch(() => undefined)
  if (c.state !== 'running' && !unlocked) return false
  const t = c.currentTime + 0.02
  ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(c, f, t + i * 0.09, 0.32, 0.17)) // C5 E5 G5 C6
  note(c, 1318.5, t + 0.42, 0.9, 0.18)                                                     // E6, held
  note(c, 1567.98, t + 0.5, 0.8, 0.1)                                                      // G6, soft sparkle on top
  return true
}
