import { useEffect, useState } from 'react'
const KEY = 'fluently_theme'
export function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    const meta = document.querySelector('meta[name="theme-color"]')
    meta?.setAttribute('content', dark ? '#0a0e23' : '#4338ca')
  }, [dark])
  const toggle = () => setDark((d) => { const n = !d; try { localStorage.setItem(KEY, n ? 'dark' : 'light') } catch { /* ignore */ } return n })
  return { dark, toggle }
}
