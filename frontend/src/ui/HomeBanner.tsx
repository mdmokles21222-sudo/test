import { useEffect, useState } from 'react'
import { get } from '../lib/api'
import { useAuth } from '../lib/auth'
import { BannerPopup } from './BannerPopup'

// Banners for signed-in users. The last ones are kept on the device so the image appears at once; the server copy then replaces them.
export function HomeBanner() {
  const { username } = useAuth(), KEY = `fluently_banners:${username}`
  const [list, setList] = useState<any[]>(() => { try { return JSON.parse(localStorage.getItem(KEY) || '[]').filter((b: any) => !b.end || Date.now() <= b.end) } catch { return [] } })
  useEffect(() => { get('/api/banners').then((j) => { setList(j.banners); try { localStorage.setItem(KEY, JSON.stringify(j.banners)) } catch { /* storage full */ } }).catch(() => {}) }, [KEY])
  return <BannerPopup list={list} />
}
