/** Copy text, also on browsers without the clipboard API. Resolves to false when nothing could be copied. */
export async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true } catch {
    const a = document.createElement('textarea')
    a.value = text; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'
    document.body.appendChild(a); a.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { ok = false }
    a.remove()
    return ok
  }
}
