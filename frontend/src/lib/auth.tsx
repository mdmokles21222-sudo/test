import { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react'
import { useRouter } from './router'
import { api, get, post, setToken, clearToken, getToken } from './api'

export type Brand = { name: string; logoV: number; contact: { whatsapp: string; facebook: string }; signup: boolean; connected: boolean; maxDevices: number }
type Status = 'loading' | 'out' | 'in'
type AuthCtx = {
  status: Status; username: string; display: string; isAdmin: boolean; brand: Brand
  login: (u: string, p: string, c?: { token: string; answer: string }) => Promise<void>; register: (u: string, p: string) => Promise<void>; logout: () => Promise<void>
}
const defaultBrand: Brand = { name: 'Fluently', logoV: 0, contact: { whatsapp: '', facebook: '' }, signup: true, connected: true, maxDevices: 1 }
const Ctx = createContext<AuthCtx | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(getToken() ? 'loading' : 'out')
  const [user, setUser] = useState({ username: '', display: '', role: 'user' })
  const [brand, setBrand] = useState<Brand>(defaultBrand)
  const { go } = useRouter()

  useEffect(() => {
    get('/api/storage-info').then((j) => setBrand({ name: j.brand?.name || 'Fluently', logoV: j.brand?.logoV || 0, contact: j.contact || defaultBrand.contact, signup: !!j.signup, connected: !!j.connected, maxDevices: j.maxDevices || 1 })).catch(() => undefined)
  }, [])
  useEffect(() => { document.title = brand.name }, [brand.name])

  useEffect(() => {
    if (!getToken()) return
    get('/api/auth/me').then((j) => { setUser({ username: j.username, display: j.display || j.username, role: j.role }); setStatus('in') })
      .catch((e) => { if (e?.status === 401) { clearToken(); setStatus('out') } else setStatus('out') })
  }, [])
  useEffect(() => {
    const out = () => { clearToken(); setStatus('out') }
    window.addEventListener('auth:expired', out)
    return () => window.removeEventListener('auth:expired', out)
  }, [])

  const finish = (j: any) => { try { sessionStorage.removeItem('logged_out') } catch { /* ignore */ } setToken(j.token); setUser({ username: j.username, display: j.display || j.username, role: j.role }); setStatus('in') }
  const login = useCallback(async (u: string, p: string, c?: { token: string; answer: string }) => { finish(await post('/api/auth/login', { username: u, password: p, ...(c ? { captchaToken: c.token, captchaAnswer: c.answer } : {}) })) }, [])
  const register = useCallback(async (u: string, p: string) => { finish(await post('/api/auth/register', { username: u, password: p })) }, [])
  const logout = useCallback(async () => { try { await api('POST', '/api/auth/logout', {}) } catch { /* already out */ } clearToken()
    // logging out yourself always lands on the index page, also in the installed app
    try { sessionStorage.setItem('logged_out', '1'); sessionStorage.removeItem('auth_notice') } catch { /* ignore */ }
    go('/', true); window.scrollTo(0, 0); setStatus('out') }, [go])

  const value = useMemo(() => ({ status, username: user.username, display: user.display, isAdmin: user.role === 'admin', brand, login, register, logout }), [status, user, brand, login, register, logout])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
export function useAuth() { const c = useContext(Ctx); if (!c) throw new Error('useAuth outside AuthProvider'); return c }
