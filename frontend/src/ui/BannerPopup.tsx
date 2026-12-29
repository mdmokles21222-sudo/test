import { useState } from 'react'
import { Banner } from '../lib/offer'
import { Link } from '../lib/router'

/** One banner at a time; closing it shows the next. */
export function BannerPopup({ list }: { list: Banner[] }) {
  const [closed, setClosed] = useState<string[]>([])
  const b = list.find((x) => !closed.includes(x.id))
  if (!b) return null
  const close = () => setClosed((c) => [...c, b.id])
  return (
    <div className="pop-bg" role="dialog" aria-modal="true" aria-label={b.title || 'Announcement'}>
      <div className="card pop">
        <button className="icon-btn pop-x" onClick={close} aria-label="Close banner">✕</button>
        {b.image && <img src={b.image} alt="" />}
        {b.title && <h2 className="pop-title">{b.title}</h2>}
        {b.text && <p className="bold" style={{ whiteSpace: 'pre-wrap' }}>{b.text}</p>}
        {b.buttonLink && (b.buttonLink.startsWith('/')
          ? <Link to={b.buttonLink} className="btn accent block" onClick={close}>{b.buttonText}</Link>
          : <a className="btn accent block" href={b.buttonLink} target="_blank" rel="noopener noreferrer" onClick={close}>{b.buttonText}</a>)}
      </div>
    </div>
  )
}
