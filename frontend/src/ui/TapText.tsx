/** Plain text where every word can be tapped for its meaning. */
export const cleanWord = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}'-]+$/gu, '')
export function TapText({ text, onWord }: { text: string; onWord: (w: string, sentence: string) => void }) {
  return (
    <>{text.split(/(\n+)/).map((chunk, ci) => /^\n+$/.test(chunk) ? <br key={ci} /> : chunk.split(/(\s+)/).map((tok, i) => {
      const w = cleanWord(tok)
      return !tok.trim() || !w ? <span key={`${ci}-${i}`}>{tok}</span> : <button type="button" key={`${ci}-${i}`} className="tw" onClick={() => onWord(w, chunk)}>{tok}</button>
    }))}</>
  )
}
