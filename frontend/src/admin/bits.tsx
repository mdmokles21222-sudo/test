import { ReactNode } from 'react'
export type Cfg = {
  storage: string; sheetUrl: string; sheetSecretSet: boolean; allowSignup: boolean; maxDevices: number; brandName: string; hasLogo: boolean
  contact: { whatsapp: string; facebook: string }; pushDevices: number; hasAssetLinks: boolean; logoV: number; adminUsername: string; adminDefaultPassword: boolean
  keys: { id: string; label: string; masked: string; enabled: boolean; addedAt: string; lastError: string; lastErrorAt: string }[]
}
export type TabProps = { cfg: Cfg; setCfg: (c: Cfg) => void; say: (m: string, ok?: boolean) => void }
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="stack-s" style={{ display: 'grid', gap: 6 }}><span className="small bold">{label}</span>{children}{hint && <span className="tiny muted">{hint}</span>}</label>
}
export function Switch({ on, onChange, label }: { on: boolean; onChange: (b: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} className="row between gap card flat tap" style={{ width: '100%', cursor: 'pointer', textAlign: 'left' }} onClick={() => onChange(!on)}><span className="small bold">{label}</span><span className={`sw ${on ? 'on' : ''}`}><i /></span></button>
}
export const fdate = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '-')
export const fday = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '-')
