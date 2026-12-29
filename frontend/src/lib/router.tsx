import { createContext, useContext, useEffect, useState, useCallback, ReactNode, MouseEvent } from 'react'

// A very small history-API router (no dependency). Paths: /, /writing, /reading, ...
type Ctx = { path: string; search: URLSearchParams; go: (to: string, replace?: boolean) => void }
const RouterCtx = createContext<Ctx>({ path: '/', search: new URLSearchParams(), go: () => undefined })

export function Router({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState(() => window.location.pathname + window.location.search)
  useEffect(() => {
    const on = () => setLoc(window.location.pathname + window.location.search)
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  const go = useCallback((to: string, replace = false) => {
    if (to === window.location.pathname + window.location.search) return
    if (replace) window.history.replaceState(null, '', to); else window.history.pushState(null, '', to)
    setLoc(to)
    window.scrollTo({ top: 0 })
  }, [])
  const [p, q] = loc.split('?')
  return <RouterCtx.Provider value={{ path: p || '/', search: new URLSearchParams(q || ''), go }}>{children}</RouterCtx.Provider>
}

export const useRouter = () => useContext(RouterCtx)

export function Link({ to, children, className, onClick, ...rest }: { to: string; children: ReactNode; className?: string; onClick?: () => void } & Record<string, unknown>) {
  const { go } = useRouter()
  return (
    <a href={to} className={className} {...rest} onClick={(e: MouseEvent) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
      e.preventDefault(); onClick?.(); go(to)
    }}>{children}</a>
  )
}
