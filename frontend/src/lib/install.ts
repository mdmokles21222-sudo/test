// "Add to home screen" support. Browsers fire beforeinstallprompt once; we keep it so the More page can offer an Install button.
type Evt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let saved: Evt | null = null
const subs = new Set<() => void>()
const KEY = 'fluently_installed'
const changed = () => subs.forEach((f) => f())
const remember = (on: boolean) => { try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY) } catch { /* ignore */ } }
export function listenForInstall() {
  // the browser only offers this while the app is not installed, so an offer also clears an old "installed" mark
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); saved = e as Evt; remember(false); changed() })
  window.addEventListener('appinstalled', () => { saved = null; remember(true); changed() })
}
export const canInstall = () => !!saved
export const isInstalled = () => {
  if (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone) return true
  try { return localStorage.getItem(KEY) === '1' } catch { return false }
}
export const onInstallChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export async function promptInstall() {
  const e = saved
  if (!e) return
  saved = null; changed()
  await e.prompt()
  const choice = await e.userChoice.catch(() => undefined)
  if (choice?.outcome === 'accepted') { remember(true); changed() }
}
