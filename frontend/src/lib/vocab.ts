import { post } from './api'

export type Entry = {
  query: string; english: string; bangla: string; partOfSpeech: string; phonetic: string; meaning: string; audio?: string
  synonyms: string[]; examples: { en: string }[]
}
const cache = new Map<string, Entry>()

/** Bangla or English word -> English, Bangla, synonyms, example sentences. Google Translate + a free dictionary; no AI request is used. Falls back to the plain dictionary lookup if the first call fails. */
export async function lookupWord(q: string): Promise<Entry> {
  const k = q.trim().toLowerCase()
  if (cache.has(k)) return cache.get(k)!
  let e: Entry
  try {
    const j = await post('/api/vocab/lookup', { word: q.trim() })
    e = { query: q.trim(), english: j.english || '', bangla: j.bangla || '', partOfSpeech: j.partOfSpeech || '', phonetic: j.phonetic || '', meaning: j.meaning || '', audio: j.audio || '', synonyms: j.synonyms || [], examples: (j.examples || []).map((x: any) => ({ en: String(x?.en ?? x) })) }
  } catch (err: any) {
    if (err?.status === 400 || err?.status === 401 || err?.status === 402) throw err
    const j = await post('/api/planner/lookup', { word: q.trim() })
    const m = j.dict?.meanings?.[0]
    e = { query: q.trim(), english: j.english || q.trim(), bangla: j.bangla || '', partOfSpeech: m?.partOfSpeech || '', phonetic: j.dict?.phonetic || '', meaning: m?.definitions?.[0] || '', synonyms: (j.dict?.synonyms || []).slice(0, 6), examples: [] }
  }
  if (!e.english && !e.bangla) throw new Error('No result for this word. Check the spelling and try again.')
  cache.set(k, e); return e
}

let clip: HTMLAudioElement | null = null
const spoken = new Map<string, string>() // text -> audio data URL, so a word is fetched from the server only once per session
const isWebView = () => /;\s*wv\)/.test(navigator.userAgent) // Android app made with web2apk: the browser voice is unreliable there

function play(src: string): Promise<void> {
  try { clip?.pause() } catch { /* ignore */ }
  clip = new Audio(src)
  return clip.play()
}

/**
 * Pronunciation without Gemini. Order:
 *  1. human recording from the free dictionary (when the word has one)
 *  2. the Android app's own voice (only if the APK has the bridge)
 *  3. the browser voice, in Chrome only (the APK WebView is skipped because it often stays silent)
 *  4. the server (/api/word-tts: Cloudflare, then Groq). Works in the APK and for any word or phrase; cached.
 */
export const speakEn = async (t: string, audio?: string) => {
  if (audio) { try { await play(audio); return } catch { /* next */ } }
  try {
    const bridge = (window as any).AndroidTTS
    if (bridge && typeof bridge.speak === 'function') { bridge.speak(t); return }
  } catch { /* next */ }
  if (!isWebView()) {
    try {
      const synth = window.speechSynthesis
      if (synth && synth.getVoices().length > 0) {
        const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; u.rate = 0.85
        synth.cancel(); synth.speak(u); return
      }
    } catch { /* next */ }
  }
  try {
    const k = t.trim().toLowerCase()
    let src = spoken.get(k)
    if (!src) {
      const j = await post('/api/word-tts', { text: t.trim() })
      if (!j?.audio) return
      src = `data:${j.mimeType || 'audio/mpeg'};base64,${j.audio}`
      if (spoken.size > 100) spoken.delete(spoken.keys().next().value as string)
      spoken.set(k, src)
    }
    await play(src)
  } catch { /* not available: stay silent */ }
}
