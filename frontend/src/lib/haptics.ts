/** Tiny "haptic" feedback: a short vibration where the phone supports it. Never throws. */
export function tick(ms = 8) { try { if ('vibrate' in navigator) navigator.vibrate(ms) } catch { /* ignore */ } }
export function success() { try { if ('vibrate' in navigator) navigator.vibrate([12, 40, 18]) } catch { /* ignore */ } }
