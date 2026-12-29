import { ReactNode, useEffect, useId, useRef, useState } from 'react'
import { tick } from '../lib/haptics'
import { LipSync } from '../lib/audio'

/**
 * The five speaking characters: friendly illustrated tutors drawn in one shared style (soft shading, large expressive eyes,
 * detailed hair, real clothes). Dania and Himel follow the two reference portraits; the others share the same face model.
 * While a voice plays, `audio` (a function returning the AnalyserNode that sits right before the speakers) drives the mouth
 * through the LipSync engine: the CSS variables --open / --wide / --round / --teeth are written on the root element every frame.
 * The eyes blink, the brows lift with the voice, the head leans in when they listen, and a tap makes them hop and greet.
 */
export type CharId = 'friendly_female' | 'calm_male' | 'professor' | 'instructor' | 'deep_pro'
export type Mood = 'idle' | 'listen' | 'talk'

type Look = {
  skin: string; skinHi: string; shade: string; blush: string; lip: string; lipDark: string; iris: [string, string]
  hair: [string, string]; brow: string; bg: [string, string]; greet: string; blink: number
}
const LOOK: Record<CharId, Look> = {
  friendly_female: { skin: '#f2c3a2', skinHi: '#fbdcc4', shade: '#d99c7a', blush: '#ef8a7b', lip: '#d9776f', lipDark: '#a8484c', iris: ['#8fc3f0', '#2e6db0'], hair: ['#8a4c3a', '#4e2820'], brow: '#2a1a18', bg: ['#fdeedd', '#f5d6b6'], greet: 'Hi! I am so glad you are here.', blink: 0 },
  calm_male: { skin: '#f3c8a8', skinHi: '#fde0cb', shade: '#d6a07f', blush: '#ea8f7e', lip: '#d38c80', lipDark: '#9c4f48', iris: ['#a9c0d3', '#4f6f8c'], hair: ['#8a5b3c', '#4a2c1b'], brow: '#4a2c1b', bg: ['#e0f0e4', '#aedcbf'], greet: 'No rush at all. Take your time.', blink: 1.3 },
  professor: { skin: '#efc4a2', skinHi: '#f8dcc4', shade: '#d09a78', blush: '#e48b78', lip: '#c98277', lipDark: '#8e4a44', iris: ['#b08a5e', '#5a3a1e'], hair: ['#f1f1f4', '#aeb0bb'], brow: '#aeb0bb', bg: ['#efe6d4', '#d4c09a'], greet: 'Splendid. Shall we begin?', blink: 2.1 },
  instructor: { skin: '#eab492', skinHi: '#f7d0b4', shade: '#cf9270', blush: '#ee8472', lip: '#d4685f', lipDark: '#9c3e42', iris: ['#96cfa8', '#3d7d5a'], hair: ['#f0c869', '#c98f2c'], brow: '#9a6a24', bg: ['#d6f1f2', '#93d8dd'], greet: 'Let us do this, one step at a time!', blink: 0.7 },
  deep_pro: { skin: '#935f40', skinHi: '#b07750', shade: '#714530', blush: '#bb6650', lip: '#a35f50', lipDark: '#5c2c27', iris: ['#8c6444', '#3a2415'], hair: ['#2c2622', '#0f0c0a'], brow: '#14100d', bg: ['#d8def0', '#a3b3df'], greet: 'Whenever you are ready.', blink: 1.8 },
}
export const CHAR_BG = (id: string) => (LOOK[id as CharId] || LOOK.friendly_female).bg

const EX = [80, 120], EY = 94

/** Large expressive eyes. The pupil group (ch-pupil) drifts when they listen; the whole group (ch-blink) blinks. */
function Eyes({ L, u, lash }: { L: Look; u: string; lash?: boolean }) {
  return (
    <g className="ch-blink" style={{ animationDelay: `${L.blink}s` }}>
      {EX.map((x, i) => (
        <g key={x}>
          <ellipse cx={x} cy={EY} rx="11" ry="10.6" fill="#fff" />
          <path d={`M${x - 11} 93 A11 10.6 0 0 1 ${x + 11} 93 Q${x} 87.500 ${x - 11} 93Z`} fill="#3a2a3a" opacity=".1" />
          <g className="ch-pupil">
            <circle cx={x} cy={EY + 1} r="7.200" fill={`url(#ir${u})`} />
            <circle cx={x} cy={EY + 1} r="3.500" fill="#1a110f" />
            <circle cx={x + 2.600} cy={EY - 2.400} r="2.300" fill="#fff" />
            <circle cx={x - 2.700} cy={EY + 4} r="1" fill="#fff" opacity=".75" />
          </g>
          <path d={`M${x - 11.600} 94 Q${x} 80.500 ${x + 11.600} 94`} fill="none" stroke="#241513" strokeWidth="2.500" strokeLinecap="round" />
          {lash && <path d={i === 0 ? `M${x - 11.600} 94 q-2.600 -.8 -3.600 -3.800` : `M${x + 11.600} 94 q2.600 -.8 3.600 -3.800`} fill="none" stroke="#241513" strokeWidth="2" strokeLinecap="round" />}
          <path d={`M${x - 8.500} 103.500 Q${x} 107 ${x + 8.500} 103.500`} fill="none" stroke={L.shade} strokeWidth="1.300" strokeLinecap="round" opacity=".55" />
        </g>
      ))}
    </g>
  )
}

/** Closed smile + an open mouth whose size and shape come from the CSS variables set by the lip-sync loop. */
function Mouth({ L, u }: { L: Look; u: string }) {
  const cav = 'M86 123 Q100 119 114 123 Q113 141 100 142 Q87 141 86 123Z'
  return (
    <g>
      <defs><clipPath id={`mc${u}`}><path d={cav} /></clipPath></defs>
      <g className="ch-closed">
        <path d="M88.500 124.800 Q100 135 111.500 124.800 Q100 129.800 88.500 124.800Z" fill={L.lip} />
        <path d="M86.500 124.400 Q93 120.600 100 122.400 Q107 120.600 113.500 124.400 Q100 127.800 86.500 124.400Z" fill={L.lipDark} opacity=".92" />
        <path d="M86 124.400 q-1.600 -1.500 -1.800 -3 M114 124.400 q1.600 -1.500 1.800 -3" fill="none" stroke={L.lipDark} strokeWidth="1.400" strokeLinecap="round" opacity=".7" />
      </g>
      <g className="ch-mouth">
        <path d={cav} fill="#3a1118" />
        <g clipPath={`url(#mc${u})`}>
          <path className="ch-teeth" d="M86 121 L114 121 L114 127.200 Q100 125.200 86 127.200Z" fill="#fff" />
          <ellipse cx="100" cy="140" rx="8.500" ry="5.500" fill="#d85f70" />
        </g>
        <path d={cav} fill="none" stroke={L.lip} strokeWidth="3.200" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <path d="M86 123 Q100 119 114 123" fill="none" stroke={L.lipDark} strokeWidth="2.200" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </g>
    </g>
  )
}
const Cheeks = ({ L }: { L: Look }) => <g className="ch-cheeks" fill={L.blush} opacity=".3"><ellipse cx="68" cy="112" rx="9" ry="6" /><ellipse cx="132" cy="112" rx="9" ry="6" /></g>
const Nose = ({ L }: { L: Look }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d="M100.500 98 q-3.800 9.500 -1.500 12.800 q3.200 1.800 6.800 -.6" stroke={L.shade} strokeWidth="2.100" />
    <path d="M97 112.600 q3 1.800 6 0" stroke={L.shade} strokeWidth="1.500" opacity=".6" />
  </g>
)
const Brows = ({ c, w = 3.400, arch = 0 }: { c: string; w?: number; arch?: number }) => (
  <g className="ch-brows" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round">
    <path d={`M66.500 79 Q79 ${70.500 - arch} 93.500 76`} /><path d={`M106.500 76 Q121 ${70.500 - arch} 133.500 79`} />
  </g>
)

function Person({ id, u }: { id: CharId; u: string }) {
  const L = LOOK[id], skin = `url(#sk${u})`, hair = `url(#hr${u})`
  const face = 'M55 86 C55 56 76 38 100 38 C124 38 145 56 145 86 C145 116 128 147 100 148 C72 147 55 116 55 86Z'
  const head = (
    <>
      <ellipse cx="54.500" cy="97" rx="6.500" ry="10" fill={skin} /><ellipse cx="145.500" cy="97" rx="6.500" ry="10" fill={skin} />
      <path d="M54 93 q-3 4 0 9 M146 93 q3 4 0 9" fill="none" stroke={L.shade} strokeWidth="1.500" strokeLinecap="round" opacity=".6" />
      <path d={face} fill={skin} />
    </>
  )
  const neck = (
    <>
      <path d="M84 130 L84 176 Q100 186 116 176 L116 130Z" fill={L.shade} />
      <path d="M84 138 Q100 160 116 138 L116 152 Q100 168 84 152Z" fill="#000" opacity=".1" />
    </>
  )
  const feat = (o: { lash?: boolean; bw?: number; arch?: number } = {}): ReactNode => (<><Cheeks L={L} /><Eyes L={L} u={u} lash={o.lash} /><Brows c={L.brow} w={o.bw} arch={o.arch} /><Nose L={L} /></>)
  const mouth = <Mouth L={L} u={u} />

  if (id === 'friendly_female') {
    // reference 1: brown bob with a top bun, big round black glasses, blue eyes, black V-neck over a white tee
    return (
      <>
        <circle cx="128" cy="36" r="15" fill={hair} /><path d="M118 31 q8 -8 18 -3 M120 42 q9 4 17 -2" fill="none" stroke="#a0634d" strokeWidth="2" strokeLinecap="round" opacity=".6" />
        <path d="M47 96 C40 52 68 30 100 30 C132 30 160 52 153 96 L156 150 Q126 160 100 146 Q74 160 44 150Z" fill={hair} />
        <path d="M24 220 C26 186 56 170 80 168 L100 196 L120 168 C144 170 174 186 176 220Z" fill="#23232b" /><path d="M80 168 L100 196 L120 168Z" fill={L.shade} />
        <path d="M88 168 L100 187 L112 168 Q100 173 88 168Z" fill="#fff" />
        <path d="M24 220 C26 186 56 170 80 168 L84 176 C60 182 40 196 38 220Z" fill="#fff" opacity=".06" />
        {neck}{head}
        <path d="M54 88 C50 54 76 40 104 42 C132 44 148 62 146 88 C142 70 128 60 110 60 C92 62 70 62 54 88Z" fill={hair} />
        <path d="M62 66 C78 52 100 50 118 54" fill="none" stroke="#b36e55" strokeWidth="2.400" strokeLinecap="round" opacity=".55" />
        {feat({ lash: true, bw: 3.800 })}{mouth}
        <g fill="none" stroke="#1c1c22" strokeWidth="3.200"><circle cx="80" cy="95" r="18" /><circle cx="120" cy="95" r="18" /><path d="M98 93 q2 -3 4 0" /><path d="M62 92 L54 90 M138 92 L146 90" strokeLinecap="round" /></g>
        <g fill="#fff" opacity=".14"><circle cx="80" cy="95" r="17" /><circle cx="120" cy="95" r="17" /></g>
        <path d="M68 86 Q72 80 80 78 M108 86 Q112 80 120 78" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".55" />
      </>
    )
  }
  if (id === 'calm_male') {
    // Himel (a boy): short side-swept brown hair with sideburns, strong brows, squarer jaw, tortoiseshell round glasses, white tee with dungaree straps
    const faceM = 'M55 86 C55 56 76 38 100 38 C124 38 145 56 145 86 C145 121 132 151 100 151 C68 151 55 121 55 86Z'
    return (
      <>
        <path d="M54 92 C46 50 70 28 102 28 C134 28 156 50 146 92 L142 74 C124 60 104 56 86 62 C70 66 60 76 54 92Z" fill={hair} />
        <path d="M22 220 C24 188 56 172 100 172 C144 172 176 188 178 220Z" fill="#f6f6f8" /><path d="M78 172 Q100 186 122 172" fill="none" stroke="#8c8f98" strokeWidth="5" strokeLinecap="round" />
        <path d="M52 176 L66 220 L48 220 Q40 196 40 188Z M148 176 L134 220 L152 220 Q160 196 160 188Z" fill="#3d5a8c" /><rect x="52" y="190" width="12" height="9" rx="2" fill="#c8ccd6" /><rect x="136" y="190" width="12" height="9" rx="2" fill="#c8ccd6" />
        <path d="M82 130 L82 176 Q100 188 118 176 L118 130Z" fill={L.shade} /><path d="M82 140 Q100 164 118 140 L118 154 Q100 170 82 154Z" fill="#000" opacity=".12" />
        <ellipse cx="54.500" cy="98" rx="7" ry="10.500" fill={skin} /><ellipse cx="145.500" cy="98" rx="7" ry="10.500" fill={skin} />
        <path d="M54 94 q-3 4 0 9 M146 94 q3 4 0 9" fill="none" stroke={L.shade} strokeWidth="1.500" strokeLinecap="round" opacity=".6" />
        <path d={faceM} fill={skin} />
        <path d="M60 112 C64 138 80 148 100 148 C120 148 136 138 140 112 C132 132 118 136 100 136 C82 136 68 132 60 112Z" fill={L.hair[1]} opacity=".1" />
        <path d="M54 84 C48 50 74 36 104 38 C134 40 152 58 146 86 L141 98 L137 80 C130 66 116 58 98 60 C80 62 66 70 62 84 L59 100Z" fill={hair} />
        <path d="M56 70 C70 48 102 42 134 56 C118 50 92 54 76 66 C68 72 62 78 56 70Z" fill={hair} />
        <path d="M64 62 C80 48 108 44 132 54 M88 52 C100 48 114 50 124 56" fill="none" stroke="#b27a52" strokeWidth="2.400" strokeLinecap="round" opacity=".65" />
        {feat({ bw: 4.600, arch: -1 })}{mouth}
        <g fill="none" stroke="#8a4a22" strokeWidth="3.800"><circle cx="80" cy="95" r="16.500" /><circle cx="120" cy="95" r="16.500" /><path d="M96.500 93 q3.500 -3 7 0" strokeWidth="3" /></g>
        <g fill="none" stroke="#2e170a" strokeWidth="3.800" strokeDasharray="7 9" opacity=".55"><circle cx="80" cy="95" r="16.500" /><circle cx="120" cy="95" r="16.500" /></g>
        <path d="M63.500 92 L55 90 M136.500 92 L145 90" stroke="#8a4a22" strokeWidth="3" strokeLinecap="round" />
        <path d="M69 88 Q73 82 80 80 M109 88 Q113 82 120 80" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".5" />
      </>
    )
  }
  if (id === 'professor') {
    return (
      <>
        <path d="M18 220 C20 186 54 170 100 170 C146 170 182 186 182 220Z" fill="#7b5b3c" />
        <g stroke="#5f4329" strokeWidth="1.400" opacity=".5" fill="none"><path d="M40 196 l10 -6 M60 206 l12 -6 M130 196 l10 -6 M148 208 l12 -6 M90 212 l10 -6" /></g>
        <path d="M80 170 L100 200 L120 170Z" fill="#f6f2ea" /><path d="M80 170 L62 182 L86 206 Z M120 170 L138 182 L114 206 Z" fill="#634629" />
        {neck}
        <path d="M100 196 l-15 -8 v16 z M100 196 l15 -8 v16 z" fill="#9c2f3b" /><circle cx="100" cy="196" r="4.200" fill="#7b2230" />
        {head}
        <path d="M56 84 C50 68 54 50 66 44 C62 60 62 72 60 92Z M144 84 C150 68 146 50 134 44 C138 60 138 72 140 92Z" fill={hair} />
        <path d="M66 50 C80 38 120 38 134 50 C118 45 84 45 66 50Z" fill={hair} />
        <path d="M56 104 C58 152 80 158 100 158 C120 158 142 152 144 104 C140 128 126 134 100 134 C74 134 60 128 56 104 Z M70 122 C82 108 118 108 130 122 C120 132 80 132 70 122Z" fill="#e3e3ea" fillRule="evenodd" />
        <g opacity=".5" stroke={L.shade} strokeWidth="1.200" fill="none" strokeLinecap="round"><path d="M64 70 q6 -3 12 0 M124 70 q6 -3 12 0 M66 100 q-3 3 -4 6 M134 100 q3 3 4 6" /></g>
        {feat({ bw: 5, arch: 1 })}
        {mouth}
        <path d="M80 117 Q90 109 100 114 Q110 109 120 117 Q110 117.500 100 116 Q90 117.500 80 117Z" fill="#eceaf0" />
        <g fill="none" stroke="#5a4630" strokeWidth="2.600"><circle cx="80" cy="95" r="16" /><circle cx="120" cy="95" r="16" /><path d="M96 94 q4 -4 8 0 M64 92 L55 90 M136 92 L145 90" strokeLinecap="round" /></g>
        <path d="M70 88 Q74 83 80 81 M110 88 Q114 83 120 81" fill="none" stroke="#fff" strokeWidth="1.800" strokeLinecap="round" opacity=".5" />
      </>
    )
  }
  if (id === 'instructor') {
    return (
      <>
        <path className="ch-pony" d="M136 50 C176 40 192 96 168 140 C170 112 160 84 138 72Z" fill={hair} />
        <path d="M50 96 C42 44 72 26 102 26 C132 26 160 44 152 96Z" fill={hair} />
        <path d="M20 220 C22 186 56 170 100 170 C144 170 178 186 180 220Z" fill="#1f9aa3" /><path d="M20 220 C22 186 56 170 100 170 L96 220Z" fill="#000" opacity=".06" />
        <path d="M78 170 Q100 200 122 170 L120 220 L80 220Z" fill="#fff" /><path d="M78 170 L100 204 L72 190Z M122 170 L100 204 L128 190Z" fill="#17858d" />
        <circle cx="76" cy="190" r="3" fill="#ffd36a" />
        {neck}{head}
        <circle cx="53" cy="108" r="3.200" fill="#f5c14a" /><circle cx="147" cy="108" r="3.200" fill="#f5c14a" />
        <path d="M54 88 C50 48 80 34 106 36 C134 38 150 58 147 90 C138 66 120 56 98 58 C76 60 62 70 54 88Z" fill={hair} />
        <path d="M62 62 C78 48 104 44 128 52 M118 44 C134 48 142 58 144 72" fill="none" stroke="#fbe29a" strokeWidth="2.400" strokeLinecap="round" opacity=".7" />
        {feat({ lash: true, bw: 3.200, arch: 1 })}{mouth}
        <path d="M146 102 q10 22 -9 38" fill="none" stroke="#2b2f3a" strokeWidth="2.600" strokeLinecap="round" /><circle cx="137" cy="141" r="4.200" fill="#2b2f3a" />
      </>
    )
  }
  return (
    <>
      <path d="M12 220 C14 184 52 168 100 168 C148 168 188 184 188 220Z" fill="#22304f" />
      <path d="M80 168 L100 204 L120 168Z" fill="#f6f8fb" />
      <path d="M80 168 L62 178 L84 196 Z M120 168 L138 178 L116 196 Z" fill="#18233c" /><path d="M100 178 l-5 6 l5 24 l5 -24 z" fill="#8f2a38" />
      {neck}
      <path d="M62 88 C58 40 142 40 138 88Z" fill={hair} opacity="0" />
      {head}
      <path d="M53 84 C50 42 76 32 100 32 C126 32 150 42 147 84 C142 64 126 56 100 56 C76 56 60 64 53 84Z" fill={hair} />
      <path d="M62 52 C80 42 120 42 138 52" fill="none" stroke="#4a4038" strokeWidth="2" strokeLinecap="round" opacity=".6" />
      <path d="M55 100 C58 148 80 158 100 158 C120 158 142 148 145 100 C141 122 126 132 100 132 C74 132 59 122 55 100 Z M80 124 Q100 112 120 124 Q108 148 100 148 Q92 148 80 124Z" fill={L.hair[0]} fillRule="evenodd" />
      {feat({ bw: 4.200, arch: 1 })}
      {mouth}<path d="M83 117 Q92 110 100 114 Q108 110 117 117 Q108 117 100 115.500 Q92 117 83 117Z" fill={L.hair[0]} />
    </>
  )
}

export function Character({ id, mood = 'idle', size = 180, head = false, sim = false, bubble = false, greetOn = 0, className = '', label, audio }: {
  id: string; mood?: Mood; size?: number; head?: boolean; sim?: boolean; bubble?: boolean; greetOn?: number; className?: string; label?: string
  /** Returns the analyser of the audio that is playing right now (or null). When given, the mouth is lip-synced to it. */
  audio?: () => AnalyserNode | null
}) {
  const cid = (LOOK[id as CharId] ? id : 'friendly_female') as CharId
  const L = LOOK[cid]
  const [hop, setHop] = useState(0), [say, setSay] = useState(''), timer = useRef<number>()
  const root = useRef<HTMLDivElement>(null), audioRef = useRef(audio)
  audioRef.current = audio
  const hasAudio = !!audio
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const react = () => {
    tick(10); setHop((h) => h + 1)
    if (bubble) { setSay(L.greet); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setSay(''), 2600) }
  }
  const uid = useId().replace(/:/g, '')
  useEffect(() => { if (greetOn) react() }, [greetOn]) // eslint-disable-line react-hooks/exhaustive-deps

  // lip-sync loop: runs only while this character is talking and has audio; everything goes back to the idle mouth when it stops
  useEffect(() => {
    const el = root.current
    if (!el) return
    const set = (o: number, w: number, r: number, t: number) => { el.style.setProperty('--open', o.toFixed(3)); el.style.setProperty('--wide', w.toFixed(3)); el.style.setProperty('--round', r.toFixed(3)); el.style.setProperty('--teeth', t.toFixed(3)) }
    if (mood !== 'talk' || !hasAudio) { set(0, 0, 0, 0); return }
    const ls = new LipSync(); (el as any).__ls = ls
    let raf = 0, last = performance.now()
    const loop = (now: number) => {
      const m = ls.update(audioRef.current?.() ?? null, Math.min(0.05, Math.max(0.001, (now - last) / 1000))); last = now
      set(m.open, m.wide, m.round, m.teeth)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(raf); set(0, 0, 0, 0) }
  }, [mood, hasAudio])

  const view = head ? '36 22 128 128' : '0 0 200 220'
  const circle = head ? { cx: 100, cy: 86, r: 64 } : { cx: 100, cy: 112, r: 100 }
  return (
    <div ref={root} className={`ch ${mood} ${sim && !hasAudio ? 'sim' : ''} ${className}`} style={{ width: size, height: head ? size : size * 1.1 }}>
      {bubble && say && <div className="ch-bubble" role="status">{say}</div>}
      <svg key={hop} className={`ch-svg ${hop ? 'hop' : ''}`} viewBox={view} role="img" aria-label={label || 'Speaking partner'} onClick={react} width="100%" height="100%">
        <defs>
          <clipPath id={`cc${uid}`}><circle cx={circle.cx} cy={circle.cy} r={circle.r} /></clipPath>
          <linearGradient id={`cg${uid}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={L.bg[0]} /><stop offset="1" stopColor={L.bg[1]} /></linearGradient>
          <radialGradient id={`sk${uid}`} cx=".42" cy=".38" r=".75"><stop offset="0" stopColor={L.skinHi} /><stop offset=".55" stopColor={L.skin} /><stop offset="1" stopColor={L.shade} /></radialGradient>
          <linearGradient id={`hr${uid}`} x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stopColor={L.hair[0]} /><stop offset="1" stopColor={L.hair[1]} /></linearGradient>
          <radialGradient id={`ir${uid}`} cx=".5" cy=".35" r=".7"><stop offset="0" stopColor={L.iris[0]} /><stop offset="1" stopColor={L.iris[1]} /></radialGradient>
        </defs>
        <circle cx={circle.cx} cy={circle.cy} r={circle.r} fill={`url(#cg${uid})`} />
        <g clipPath={`url(#cc${uid})`}><g className="ch-body"><g className="ch-head"><Person id={cid} u={uid} /></g></g></g>
      </svg>
    </div>
  )
}
