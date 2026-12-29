// One place for page entrance animations, using only browser APIs (no animation library to download).
const ITEMS = '.screen-in > *:not(.home-grid), .screen-in > .stack-s > *, .home-col > *, .grid2 > *, .cols2 > *'
const GROUP = '.grid2, .cols2, .stack-s'

export function startMotion() {
  const root = document.getElementById('root')
  if (!root || !('IntersectionObserver' in window) || !Element.prototype.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  document.documentElement.classList.add('motion')
  const seen = new WeakSet<Element>()
  const io = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, n) => {
      const el = e.target as HTMLElement, parent = el.parentElement
      io.unobserve(el)
      const i = Array.prototype.indexOf.call(parent?.children || [], el)
      const from = parent?.matches('.grid2, .cols2') ? `translateX(${i % 2 ? 28 : -28}px)` : el.matches('h1, h2, header, .row') && i === 0 ? 'translateY(-18px)' : 'translateY(24px)'
      el.style.opacity = ''
      // "backwards" holds the start frame during the delay and leaves no style behind afterwards
      el.animate([{ opacity: 0, transform: from }, { opacity: 1, transform: 'none' }], { duration: 500, delay: Math.min(n, 6) * 60, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })
    })
  })
  const reveal = (el: HTMLElement) => {
    if (seen.has(el)) return
    seen.add(el)
    if (document.body.classList.contains('exam-mode') || el.matches('.dock, .chars, .sheet-bg') || el.style.transform || el.style.opacity) return
    if (el.matches(GROUP) && el.parentElement?.matches('.screen-in')) return // its children animate one by one
    el.style.opacity = '0'
    io.observe(el)
  }
  const scan = () => root.querySelectorAll<HTMLElement>(ITEMS).forEach(reveal)
  new MutationObserver(scan).observe(root, { childList: true, subtree: true })
  scan()
}
