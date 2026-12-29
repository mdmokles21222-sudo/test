// Small audio helpers shared by Speaking (live + previews). PCM16 little-endian base64 <-> Float32.
export function b64ToPcm16(b64: string): Int16Array {
  const bin = atob(b64), u = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i)
  return new Int16Array(u.buffer, 0, Math.floor(u.length / 2))
}
export function pcm16ToB64(p: Int16Array): string {
  const u = new Uint8Array(p.buffer, p.byteOffset, p.byteLength)
  let s = ''
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000))
  return btoa(s)
}
export function downsampleTo16k(input: Float32Array, rate: number): Int16Array {
  const ratio = rate / 16000, n = Math.floor(input.length / ratio), out = new Int16Array(n)
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio), b = Math.min(input.length, Math.floor((i + 1) * ratio))
    let sum = 0, c = 0
    for (let j = a; j < b; j++) { sum += input[j]; c++ }
    const v = Math.max(-1, Math.min(1, c ? sum / c : 0))
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff
  }
  return out
}
/** Plays queued PCM chunks gaplessly. */
export class PcmPlayer {
  ctx: AudioContext; next = 0; sources = new Set<AudioBufferSourceNode>(); analyser: AnalyserNode
  constructor(public rate = 24000) {
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)()
    this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 512; this.analyser.smoothingTimeConstant = 0.35; this.analyser.connect(this.ctx.destination)
  }
  get playing() { return this.sources.size > 0 }
  push(p: Int16Array) {
    if (this.ctx.state === 'suspended') this.ctx.resume()
    const buf = this.ctx.createBuffer(1, p.length, this.rate), ch = buf.getChannelData(0)
    for (let i = 0; i < p.length; i++) ch[i] = p[i] / 32768
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.connect(this.analyser)
    const t = Math.max(this.ctx.currentTime + 0.03, this.next); src.start(t); this.next = t + buf.duration
    this.sources.add(src); src.onended = () => this.sources.delete(src)
  }
  stop() { this.sources.forEach((s) => { try { s.stop() } catch { /* already stopped */ } }); this.sources.clear(); this.next = 0 }
  close() { this.stop(); this.ctx.close().catch(() => undefined) }
}

/** Loudness 0..1 of an analyser right now (RMS of the waveform, boosted so normal speech reaches ~0.6-1). */
export function levelOf(an: AnalyserNode, buf: Uint8Array): number {
  an.getByteTimeDomainData(buf as Uint8Array<ArrayBuffer>)
  let sum = 0
  for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v }
  return Math.min(1, Math.sqrt(sum / buf.length) * 4.5)
}

/** Mouth pose 0..1 each: how far the jaw is open, how wide ("ee"/"s") or rounded ("oo") the lips are, and how much of the teeth show. */
export type Mouth = { open: number; wide: number; round: number; teeth: number }
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)

/**
 * Lightweight audio-driven lip-sync, no network and no extra dependency. Each frame it reads the analyser that sits right
 * before the speakers, so the mouth follows exactly what is being heard. Loudness sets how far the mouth opens, and the
 * spectrum picks the shape: energy around 500-1000 Hz = open vowels ("ah"), 1-2.6 kHz = spread front vowels ("ee"),
 * only very low energy = rounded ("oo"), mostly above 3.5 kHz = hissing consonants ("s", "f": narrow gap, teeth).
 * Silence closes the mouth. Opening is faster than closing, which is how real speech looks.
 */
export class LipSync {
  m: Mouth = { open: 0, wide: 0, round: 0, teeth: 0 }; cen = 0
  private fb = new Uint8Array(0); private tb = new Uint8Array(0); private peak = 0.2
  update(an: AnalyserNode | null, dt: number): Mouth {
    let t: Mouth = { open: 0, wide: 0, round: 0, teeth: 0 }
    if (an) {
      if (this.fb.length !== an.frequencyBinCount) { this.fb = new Uint8Array(an.frequencyBinCount); this.tb = new Uint8Array(an.fftSize) }
      const level = levelOf(an, this.tb)
      this.peak = Math.max(level, this.peak * Math.pow(0.5, dt / 4)) // loudest recent level, halves every 4 s, so quiet voices still open the mouth
      if (level > 0.04) {
        an.getByteFrequencyData(this.fb as Uint8Array<ArrayBuffer>)
        const hz = an.context.sampleRate / an.fftSize, top = this.fb.length - 1
        const band = (a: number, b: number) => { const i0 = Math.max(1, Math.round(a / hz)), i1 = Math.min(top, Math.max(i0 + 1, Math.round(b / hz))); let s = 0; for (let i = i0; i < i1; i++) { const v = this.fb[i] / 255; s += v * v } return s / (i1 - i0) }
        const A = band(120, 450), B = band(450, 1000), C = band(1000, 2600), D = band(3500, 9000), tot = A + B + C + D + 1e-6
        const sb = B / tot, sc = C / tot, sd = D / tot
        // spectral centroid of the voiced range (150-3000 Hz): low = rounded "oo", middle = open "ah", high = spread "ee"
        let num = 0, den = 1e-6
        for (let i = Math.max(1, Math.round(150 / hz)), e = Math.min(top, Math.round(3000 / hz)); i <= e; i++) { const v = this.fb[i] / 255, p = v * v; num += p * i * hz; den += p }
        const cen = (this.cen = num / den), ramp = (x: number, a: number, b: number) => clamp01((x - a) / (b - a))
        const norm = clamp01(level / Math.max(0.25, this.peak)), gate = clamp01(norm * 2.5)
        const round = ramp(-cen, -1200, -950) * gate, wide = ramp(cen, 1350, 1650) * gate
        let open = Math.pow(norm, 0.85) * (0.55 + 0.6 * sb + 0.2 * sc) * (1 - 0.4 * round - 0.35 * wide)
        let teeth = clamp01(0.25 + sc * 1.4 + sd * 1.6 + wide * 0.5)
        let w2 = wide
        if (sd > 0.32) { open = Math.min(open, 0.28); w2 = Math.max(w2, 0.6); teeth = 1 } // s, f, sh: narrow gap, teeth showing
        t = { open: clamp01(open), wide: w2, round, teeth: open > 0.12 ? teeth : 0 }
      }
    }
    const k = (tau: number) => 1 - Math.exp(-dt / tau), m = this.m
    for (const key of ['open', 'wide', 'round', 'teeth'] as const) m[key] += (t[key] - m[key]) * k(t[key] > m[key] ? 0.035 : 0.075)
    if (m.open < 0.004) m.open = 0
    return m
  }
}
