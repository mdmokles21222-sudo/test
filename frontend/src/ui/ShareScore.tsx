import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../lib/auth'
import { post } from '../lib/api'
import { Btn } from './kit'

type Props = { title: string; overall: number; bands: { name: string; band: number; color: string }[] }
const band = (n: number) => Number(n).toFixed(1)

export function draw(c: HTMLCanvasElement, user: string, { title, overall, bands }: Props) {
  const g = c.getContext('2d')!
  const text = (t: string, x: number, y: number, size: number, color = '#fff', weight = 800, align: CanvasTextAlign = 'left') => { g.font = `${weight} ${size}px system-ui, sans-serif`; g.fillStyle = color; g.textAlign = align; g.fillText(t, x, y, 920) }
  const box = (x: number, y: number, w: number, h: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 28) : g.rect(x, y, w, h); g.fill() }
  const bg = g.createLinearGradient(0, 0, 1080, 1350); bg.addColorStop(0, '#0d1430'); bg.addColorStop(1, '#1b2a63')
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350)
  box(80, 76, 96, 96, '#2f6bff'); text('F', 128, 146, 62, '#fff', 800, 'center')
  text('IELTS Fluently', 204, 142, 52)
  text('MOCK TEST RESULT', 1000, 138, 26, '#9fb0e0', 700, 'right')
  text(user, 80, 300, 68)
  text('completed a full IELTS-style mock test', 80, 354, 34, '#b8c4ea', 500)
  text('ESTIMATED OVERALL BAND', 80, 460, 30, '#ff9a4d', 700)
  text(band(overall), 70, 700, 260)
  bands.forEach((b, i) => {
    const x = 80 + (i % 2) * 470, y = 760 + Math.floor(i / 2) * 180
    box(x, y, 450, 160, 'rgba(255,255,255,.09)'); box(x + 28, y + 34, 12, 92, b.color)
    text(b.name, x + 66, y + 94, 38, '#dbe3ff', 600); text(band(b.band), x + 420, y + 108, 72, '#fff', 800, 'right')
  })
  text(title, 80, 1176, 30, '#9fb0e0', 500)
  box(80, 1212, 920, 90, '#ff7a1a')
  text(`Take your IELTS mock test at ${location.host}`, 540, 1270, 36, '#fff', 800, 'center')
}

async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); return true } catch {
    const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select()
    const ok = document.execCommand('copy'); a.remove(); return ok
  }
}

export function ShareScore(props: Props) {
  const ref = useRef<HTMLCanvasElement>(null), { username } = useAuth()
  const [link, setLink] = useState(''), [msg, setMsg] = useState(''), [open, setOpen] = useState(false), [copied, setCopied] = useState(false)
  useEffect(() => { if (ref.current) draw(ref.current, username || 'Student', props) })
  const key = props.bands.map((b) => b.band).join()
  // the link is made before any click, so copy and share run directly from the click
  const make = () => { setMsg(''); post('/api/share', { title: props.title, bands: props.bands.map((b) => b.band) }).then((j) => setLink(`${location.origin}/share?r=${j.token}`)).catch(() => setMsg('Could not create your link. Check your internet and try again.')) }
  useEffect(make, [key])
  const text = `My estimated IELTS mock band is ${band(props.overall)}. See my result:`
  const file = () => new Promise<File>((ok, no) => ref.current!.toBlob((b) => (b ? ok(new File([b], 'ielts-fluently-score.png', { type: 'image/png' })) : no()), 'image/png'))
  const save = async () => { const url = URL.createObjectURL(await file()), a = document.createElement('a'); a.href = url; a.download = 'ielts-fluently-score.png'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000); setMsg('Image saved to your downloads.') }
  const share = () => {
    if (!link) return make()
    setOpen(true)
    if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: 'IELTS Fluently', text, url: link }).catch(() => {})
  }
  const copy = async () => { if (!link) return make(); setOpen(true); const ok = await copyText(link); setCopied(ok); setMsg(ok ? 'Link copied.' : 'Select the link below and copy it.') }
  const q = encodeURIComponent
  return (
    <div className="card stack-s">
      <div><h2 className="h2">Your mock result</h2><p className="small muted">Post it on Facebook or WhatsApp, or save the image.</p></div>
      <div className="share-grid">
        <canvas ref={ref} width={1080} height={1350} role="img" aria-label={`Overall band ${band(props.overall)}. ${props.bands.map((b) => `${b.name} ${band(b.band)}`).join(', ')}`} />
        <div className="stack-s">
          <Btn block kind="accent" onClick={share}>Share result</Btn><Btn block kind="outline" onClick={() => void save()}>Download image</Btn><Btn block kind="outline" onClick={() => void copy()}>{copied ? 'Copied ✓' : 'Copy link'}</Btn>
          {msg && <p className="small bold" role="status">{msg}</p>}
          {open && link && <><input className="input" readOnly value={link} aria-label="Your result link" onFocus={(e) => e.target.select()} />
            <div className="row gap"><a className="btn outline sm grow" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${q(`${text} ${link}`)}`}>WhatsApp</a><a className="btn outline sm grow" target="_blank" rel="noopener noreferrer" href={`https://www.facebook.com/sharer/sharer.php?u=${q(link)}`}>Facebook</a></div></>}
        </div>
      </div>
    </div>
  )
}
