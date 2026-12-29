import { useRef } from 'react'
/** Horizontal swipe on touch screens. Ignores mostly-vertical moves so page scrolling still works. */
export function useSwipe(onLeft: () => void, onRight: () => void) {
  const s = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: React.TouchEvent) => { const t = e.touches[0]; s.current = { x: t.clientX, y: t.clientY } },
    onTouchEnd: (e: React.TouchEvent) => {
      const a = s.current; s.current = null; if (!a) return
      const t = e.changedTouches[0], dx = t.clientX - a.x, dy = t.clientY - a.y
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.6) (dx < 0 ? onLeft : onRight)()
    },
  }
}
