import { createContext, useContext, useState, useCallback, ReactNode, useRef } from 'react'

type T = { id: number; text: string; kind: 'info' | 'good' | 'warn' }
const C = createContext<{ toast: (text: string, kind?: T['kind']) => void }>({ toast: () => undefined })

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([])
  const n = useRef(0)
  const toast = useCallback((text: string, kind: T['kind'] = 'info') => {
    const id = ++n.current
    setItems((a) => [...a.slice(-2), { id, text, kind }])
    setTimeout(() => setItems((a) => a.filter((x) => x.id !== id)), 3200)
  }, [])
  return (
    <C.Provider value={{ toast }}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
      </div>
    </C.Provider>
  )
}
export const useToast = () => useContext(C)
