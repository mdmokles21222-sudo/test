import { useCallback, useEffect, useRef, useState } from 'react'
import { get, post } from '../lib/api'
import { SkillHero } from '../ui/SkillHero'
import { Btn, Skeleton } from '../ui/kit'
import { Icon } from '../ui/Icon'
import { Character } from '../ui/Character'
import { PcmPlayer, b64ToPcm16 } from '../lib/audio'
import { useLiveCall } from '../lib/liveCall'

type Voice = { id: string; name: string; label: string; accent?: string; description: string }
const VOICE_KEY = 'dania_voice' // same key as before so students keep their choice
const FALLBACK: Voice[] = [
  { id: 'friendly_female', name: 'Dania', label: 'Dania', accent: 'Warm, American-style', description: 'Friendly and supportive' },
  { id: 'calm_male', name: 'Himel', label: 'Himel', accent: 'Calm, relaxed British-style', description: 'Calm and conversational' },
  { id: 'professor', name: 'Professor Whitfield', label: 'Professor Whitfield', accent: 'Formal British', description: 'Patient and knowledgeable' },
  { id: 'instructor', name: 'Olivia Brooks', label: 'Olivia Brooks', accent: 'Clear Australian-style', description: 'Clear and structured' },
  { id: 'deep_pro', name: 'Marcus Reid', label: 'Marcus Reid', accent: 'Steady North American', description: 'Steady and firm' },
]

export function Speaking() {
  const [voices, setVoices] = useState<Voice[] | null>(null)
  const [voice, setVoice] = useState(() => { try { return localStorage.getItem(VOICE_KEY) || 'friendly_female' } catch { return 'friendly_female' } })
  const [prev, setPrev] = useState(''), [canPrev, setCanPrev] = useState(true), [pmsg, setPmsg] = useState('')
  const top = useRef<HTMLDivElement>(null)
  const [simId, setSimId] = useState(''), [greet, setGreet] = useState(0)
  // the character strip: arrow buttons, mouse drag and a thin scrollbar make it scrollable on a PC (touch screens just swipe)
  const strip = useRef<HTMLDivElement>(null), drag = useRef({ down: false, x: 0, left: 0, moved: false })
  const [edge, setEdge] = useState({ l: false, r: false })
  const measure = useCallback(() => { const e = strip.current; if (e) setEdge({ l: e.scrollLeft > 4, r: e.scrollLeft + e.clientWidth < e.scrollWidth - 4 }) }, [])
  const slide = (dir: number) => strip.current?.scrollBy({ left: dir * Math.max(200, (strip.current?.clientWidth || 300) * 0.8), behavior: 'smooth' })
  const prevAn = useRef<AnalyserNode | null>(null) // analyser of the voice preview that is playing, so the character's mouth follows it
  useEffect(() => { get('/api/live-voices').then((j) => setVoices(j.voices)).catch(() => setVoices(FALLBACK)) }, [])
  const who = (voices || FALLBACK).find((v) => v.id === voice) || FALLBACK[0]
  const call = useLiveCall({ voice, denied: `Please allow the microphone to talk to ${who.name}. You can change it in your browser settings.` })
  const { state, speaking, callRef } = call, msg = call.msg || pmsg, start = call.start

  function pick(id: string) { setVoice(id); top.current?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); setGreet((g) => g + 1); try { localStorage.setItem(VOICE_KEY, id) } catch { /* ignore */ } }
  async function preview(id: string) {
    setPrev(id)
    try {
      const j = await post('/api/tts', { preview: id })
      if (j.fallback || !j.audio) { setCanPrev(false); return }
      const pcm = b64ToPcm16(j.audio), rate = j.sampleRate || 24000
      const p = new PcmPlayer(rate); p.push(pcm); prevAn.current = p.analyser; setTimeout(() => { if (prevAn.current === p.analyser) prevAn.current = null; p.close() }, 12000)
      setSimId(id); setTimeout(() => setSimId((cur) => (cur === id ? '' : cur)), Math.min(12000, (pcm.length / rate) * 1000 + 300)) // the character talks for as long as the preview plays
    } catch (e: any) { setPmsg(e?.message || 'Preview is not available right now.') } finally { setPrev('') }
  }
  const audioFor = (id: string) => (state === 'live' && id === voice ? call.getAnalyser : simId === id ? () => prevAn.current : undefined)
  const live = state === 'live', busy = state === 'connecting'
  useEffect(() => { measure(); window.addEventListener('resize', measure); return () => window.removeEventListener('resize', measure) }, [voices, live, busy, measure])
  const label = busy ? 'Connecting...' : live ? (speaking ? 'Speaking' : 'Listening') : 'Ready when you are'
  return (
    <div className="stack screen-in speaking-page">
      <SkillHero kind="speaking" title="Speaking" sub="Talk out loud in a calm space. No judgment, no score, just practice." />
      <div className="call-card" ref={top}>
        {(live || busy) && <div className="statusline"><span className={`cdot ${live ? (speaking ? 'talk' : '') : 'off'}`} />{live ? 'Online' : 'Connecting'}</div>}
        <div ref={callRef} className={`call ${live ? (speaking ? 'talk' : 'listen') : 'idle'}`}>
          <span className="ring r3" aria-hidden /><span className="ring r2" aria-hidden /><span className="ring r1" aria-hidden />
          <div className="stage"><Character id={voice} size={212} bubble greetOn={greet} label={`${who.name}. Tap to say hi.`} mood={live ? (speaking ? 'talk' : 'listen') : simId === voice ? 'talk' : 'idle'} sim={!live && simId === voice} audio={audioFor(voice)} /></div>
        </div>
        <h2 className="h2" style={{ marginTop: 6 }} aria-live="polite">{label}</h2>
        <p className="muted" style={{ fontWeight: 700 }}>{live || busy ? `You are talking with ${who.name}` : who.name}</p>
        <p className="small muted">{live ? 'Just talk naturally. You can interrupt any time. Mistakes are fine here.' : 'This is a safe space. Nothing is graded, and nobody hears this call.'}</p>
        {live || busy ? <Btn kind="danger" onClick={call.end} style={{ marginTop: 12 }}>End call</Btn>
          : <Btn kind="accent" size="lg" onClick={start} style={{ marginTop: 12 }}><Icon n="mic" size={20} /> {state === 'ended' ? `Call ${who.name} again` : `Talk to ${who.name}`}</Btn>}
        {!(live || busy) && canPrev && <div style={{ marginTop: 8 }}><Btn size="sm" kind="outline" loading={prev === who.id} onClick={() => preview(who.id)}><Icon n="play" size={16} /> Hear {who.name}</Btn></div>}
        {msg && <div className="err" role="alert" style={{ marginTop: 10 }}>{msg}</div>}
      </div>
      {!(live || busy) && <div className="stack-s"><h2 className="h2">Other speaking partners</h2><p className="small muted">Tap a character to pick them, or tap Hear to listen to their voice first.</p>
        {!voices ? <Skeleton h={190} /> : <div className="chars-wrap">
          {edge.l && <button type="button" className="chars-arrow left" aria-label="Show characters on the left" onClick={() => slide(-1)}>‹</button>}
          {edge.r && <button type="button" className="chars-arrow right" aria-label="Show more characters on the right" onClick={() => slide(1)}>›</button>}
          <div className="chars" ref={strip} onScroll={measure} role="group" aria-label="Other speaking partners"
            onPointerDown={(e) => { if (e.pointerType !== 'mouse' || !strip.current) return; drag.current = { down: true, x: e.clientX, left: strip.current.scrollLeft, moved: false } }}
            onPointerMove={(e) => { const d = drag.current; if (!d.down || !strip.current) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 5) { d.moved = true; strip.current.classList.add('drag') } if (d.moved) strip.current.scrollLeft = d.left - dx }}
            onPointerUp={() => { drag.current.down = false; strip.current?.classList.remove('drag'); window.setTimeout(() => { drag.current.moved = false }, 0) }}
            onPointerLeave={() => { drag.current.down = false; strip.current?.classList.remove('drag') }}>
          {voices.filter((v) => v.id !== who.id).map((v) => (
            <div key={v.id} className="char-card" onClick={() => { if (!drag.current.moved) pick(v.id) }} role="button" aria-label={`Choose ${v.name}`} tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pick(v.id)}>
              <Character id={v.id} head size={96} mood={simId === v.id ? 'talk' : 'idle'} sim={simId === v.id} label={v.name} audio={audioFor(v.id)} />
              <b>{v.name}</b>
              <span className="tiny muted">{v.description}</span>
              {canPrev && <Btn size="sm" kind="outline" loading={prev === v.id} onClick={(e) => { e.stopPropagation(); if (!drag.current.moved) preview(v.id) }}><Icon n="play" size={16} /> Hear</Btn>}
            </div>))}
          </div>
        </div>}
      </div>}
    </div>
  )
}
