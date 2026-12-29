import { useEffect, useRef, useState } from 'react'
import { get } from '../lib/api'
import { draw } from '../ui/ShareScore'

const PARTS = [['Listening', '#2f6bff'], ['Reading', '#2fb457'], ['Writing', '#ff7a1a'], ['Speaking', '#8b5cf6']]

export function SharePage() {
  const ref = useRef<HTMLCanvasElement>(null), [r, setR] = useState<any>(null), [err, setErr] = useState('')
  useEffect(() => { get(`/api/share/${encodeURIComponent(new URLSearchParams(location.search).get('r') || 'x')}`).then(setR).catch((e) => setErr(e.message)) }, [])
  useEffect(() => { if (r && ref.current) draw(ref.current, r.user, { title: r.title, overall: r.overall, bands: PARTS.map(([name, color], i) => ({ name, color, band: r.bands[i] })) }) }, [r])
  return <main className="share-view">
    {err ? <p className="err">{err}</p> : <canvas ref={ref} width={1080} height={1350} role="img" aria-label="IELTS mock result" />}
    <a className="btn accent block" href="/">Try IELTS Fluently yourself</a>
  </main>
}
