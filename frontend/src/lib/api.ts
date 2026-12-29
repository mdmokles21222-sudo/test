// All network calls go through here. The session itself now lives in an httpOnly cookie the server sets
// (SECURITY PATCH: a script running on the page, e.g. from an XSS bug, can no longer read it out of
// localStorage) - the browser attaches it to same-origin requests on its own. A second, plain cookie
// ('fl_csrf') is readable by our own JS; we echo it back as a header on anything that changes data, which a
// malicious cross-site page cannot do, since it cannot read that cookie itself (same-origin policy).
const CSRF_COOKIE = 'fl_csrf'

const readCookie = (name: string) => {
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return m ? decodeURIComponent(m[1]) : ''
}
/** True once the server has given us a session cookie; used only to decide whether to check /api/auth/me. */
export const getToken = () => readCookie(CSRF_COOKIE)
/** No-op: the server already set the cookies on its response. Kept so call sites don't need to change. */
export const setToken = (_t: string) => { /* cookie-based now, nothing to store client-side */ }
export const clearToken = () => { try { document.cookie = `${CSRF_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax` } catch { /* ignore */ } }

export class ApiError extends Error {
  status: number; code?: string; retryAfter?: number; data?: any
  constructor(message: string, status: number, code?: string, retryAfter?: number, data?: any) { super(message); this.data = data; this.status = status; this.code = code; this.retryAfter = retryAfter }
}

export async function rawFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getToken()
  const method = (init.method || 'GET').toUpperCase()
  const needsCsrf = token && !['GET', 'HEAD', 'OPTIONS'].includes(method)
  const res = await fetch(path, { ...init, credentials: 'same-origin', headers: { ...(init.headers as Record<string, string>), ...(needsCsrf ? { 'X-Csrf-Token': token } : {}) } })
  if (res.status === 401 && token) {
    res.clone().json().then((j) => {
      if (j?.code === 'session_ended' && j.error) { try { sessionStorage.setItem('auth_notice', j.error) } catch { /* ignore */ } }
    }).catch(() => undefined).finally(() => window.dispatchEvent(new Event('auth:expired')))
  }
  if (res.status === 402) res.clone().json().then((j) => { if (j?.code === 'locked') window.dispatchEvent(new Event('billing:locked')) }).catch(() => undefined)
  return res
}

/** JSON request. Throws ApiError with a message that is safe to show to the student. */
export async function api<T = any>(method: string, path: string, body?: unknown, opts: { keepalive?: boolean } = {}): Promise<T> {
  let res: Response
  try {
    res = await rawFetch(path, { method, headers: body !== undefined ? { 'Content-Type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : undefined, keepalive: opts.keepalive })
  } catch {
    throw new ApiError('No internet connection. Check your network and try again.', 0, 'offline')
  }
  let j: any = null
  try { j = await res.json() } catch { /* not json */ }
  if (!res.ok || (j && j.ok === false)) {
    throw new ApiError((j && j.error) || `Something went wrong (${res.status}). Please try again.`, res.status, j?.code, j?.retryAfter, j)
  }
  if (j === null) throw new ApiError('The server sent an unreadable answer. Please try again.', res.status)
  return j as T
}

export const get = <T = any>(p: string) => api<T>('GET', p)
export const post = <T = any>(p: string, b?: unknown) => api<T>('POST', p, b ?? {})
export const put = <T = any>(p: string, b?: unknown, o?: { keepalive?: boolean }) => api<T>('PUT', p, b ?? {}, o)
export const patch = <T = any>(p: string, b?: unknown) => api<T>('PATCH', p, b ?? {})
export const del = <T = any>(p: string) => api<T>('DELETE', p)
