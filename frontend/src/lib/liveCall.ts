import { useCallback, useEffect, useRef, useState } from 'react'
import { PcmPlayer, b64ToPcm16, pcm16ToB64, downsampleTo16k, levelOf } from './audio'

/**
 * One live voice call (microphone <-> character) with the loudness rings.
 * Used by the Speaking practice screen and by the Mock Test speaking section.
 * Attach `callRef` to the element that holds the rings: the hook writes --lvl (0..1) on it every frame.
 */
export function useLiveCall(opts: { voice: string; extraQuery?: string; onTextIn?: (t: string) => void; onTextOut?: (t: string) => void; denied?: string }) {
  const [state, setState] = useState<'idle' | 'connecting' | 'live' | 'ended'>('idle')
  const [speaking, setSpeaking] = useState(false), [msg, setMsg] = useState('')
  const callRef = useRef<HTMLDivElement>(null)
  const r = useRef<{ ws?: WebSocket; stream?: MediaStream; ctx?: AudioContext; proc?: ScriptProcessorNode; player?: PcmPlayer; micAn?: AnalyserNode }>({})
  const speakRef = useRef(false), speechMs = useRef(0), cb = useRef(opts)
  cb.current = opts

  const setTalk = (v: boolean) => { speakRef.current = v; setSpeaking(v) }
  const stop = useCallback(() => {
    const x = r.current
    try { x.ws?.close() } catch { /* ignore */ } try { x.proc?.disconnect() } catch { /* ignore */ }
    x.stream?.getTracks().forEach((t) => t.stop()); x.ctx?.close().catch(() => undefined); x.player?.close(); r.current = {}; setTalk(false)
  }, [])
  useEffect(() => () => stop(), [stop])

  // rings follow whoever is louder right now: the character while it talks, otherwise the student's microphone
  useEffect(() => {
    if (state !== 'live') { callRef.current?.style.setProperty('--lvl', '0'); return }
    let raf = 0, smooth = 0, last = performance.now()
    const mb = new Uint8Array(512), pb = new Uint8Array(512)
    const tick = (now: number) => {
      const x = r.current
      let raw = 0
      if (speakRef.current && x.player) raw = levelOf(x.player.analyser, pb)
      else if (x.micAn) { raw = levelOf(x.micAn, mb); if (raw > 0.08) speechMs.current += now - last }
      last = now
      smooth = raw > smooth ? smooth + (raw - smooth) * 0.6 : smooth + (raw - smooth) * 0.15
      callRef.current?.style.setProperty('--lvl', smooth.toFixed(3))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state])

  // if the voice finished playing on its own, go back to "Listening" without waiting for a message
  useEffect(() => {
    if (state !== 'live' || !speaking) return
    const t = setInterval(() => { if (r.current.player && !r.current.player.playing) setTalk(false) }, 400)
    return () => clearInterval(t)
  }, [state, speaking])

  const start = useCallback(async () => {
    setMsg(''); setState('connecting'); speechMs.current = 0
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)(), player = new PcmPlayer(24000)
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      // SECURITY PATCH: the session token is an httpOnly cookie now, so it can't be read here any more -
      // the browser attaches that cookie to this same-origin WebSocket handshake on its own.
      const q = `voice=${encodeURIComponent(cb.current.voice)}${cb.current.extraQuery ? '&' + cb.current.extraQuery : ''}`
      const ws = new WebSocket(`${proto}://${location.host}/live?${q}`)
      r.current = { ws, stream, ctx, player }
      ws.onmessage = (ev) => {
        let m: any; try { m = JSON.parse(ev.data) } catch { return }
        if (m.type === 'ready') {
          setState('live')
          const src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), an = ctx.createAnalyser()
          an.fftSize = 512; src.connect(an); r.current.micAn = an
          proc.onaudioprocess = (e) => { if (ws.readyState === 1) ws.send(JSON.stringify({ audio: pcm16ToB64(downsampleTo16k(e.inputBuffer.getChannelData(0), ctx.sampleRate)) })) }
          src.connect(proc); proc.connect(ctx.destination); r.current.proc = proc
        } else if (m.type === 'audio' && m.audio) { player.push(b64ToPcm16(m.audio)); setTalk(true) }
        else if (m.type === 'interrupted') { player.stop(); setTalk(false) }
        else if (m.type === 'turn_complete') setTimeout(() => setTalk(player.playing), 300)
        else if (m.type === 'text_in' && m.text) cb.current.onTextIn?.(String(m.text))
        else if (m.type === 'text_out' && m.text) cb.current.onTextOut?.(String(m.text))
        else if (m.type === 'error') { setMsg(m.message || 'Something went wrong. Try again.'); stop(); setState('ended') }
      }
      ws.onclose = (ev) => { setMsg(ev.code === 4001 ? 'You signed in on another device, so this call ended.' : ev.code === 4002 ? 'This call reached its time limit. Start a new call to keep practising.' : ''); stop(); setState('ended') }
      ws.onerror = () => { setMsg('Could not connect. Check your internet and try again.') }
    } catch (e: any) {
      stop(); setState('idle')
      setMsg(e?.name === 'NotAllowedError' ? (cb.current.denied || 'Please allow the microphone. You can change it in your browser settings.')
        : e?.name === 'NotReadableError' || e?.name === 'AbortError' ? 'The microphone is busy. Close other apps that use it (calls, recorder), then try again.'
        : e?.name === 'NotFoundError' ? 'No microphone was found on this device.'
        : `Could not start the call. Please try again. (${e?.name || 'Error'}: ${String(e?.message || e).slice(0, 120)})`)
    }
  }, [stop])

  const end = useCallback(() => { stop(); setState('ended') }, [stop])
  /** Sends a text message into the call (used for the examiner's [TEST CONTROL] cues). */
  const send = useCallback((text: string) => { const ws = r.current.ws; if (ws && ws.readyState === 1) { ws.send(JSON.stringify({ text })); return true } return false }, [])
  const speechSeconds = useCallback(() => Math.round(speechMs.current / 1000), [])
  /** The analyser right before the speakers (what the student hears), for the character's lip-sync. */
  const getAnalyser = useCallback(() => r.current.player?.analyser ?? null, [])
  return { state, speaking, msg, callRef, start, end, send, speechSeconds, getAnalyser }
}
