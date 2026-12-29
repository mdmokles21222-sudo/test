import { usePlanner } from '../lib/planner'
import { Entry, speakEn } from '../lib/vocab'
import { Btn } from './kit'
import { Icon } from './Icon'
import { useToast } from '../lib/toast'

/** Result of a word lookup: English, Bangla, similar words (tap to search), example sentences, Save. */
export function WordCard({ e, onSearch, sentence }: { e: Entry; onSearch?: (w: string) => void; sentence?: string }) {
  const p = usePlanner(), { toast } = useToast()
  const en = e.english || e.query
  const bnQuery = /[\u0980-\u09FF]/.test(e.query)
  const saved = p.s.vocab.some((v) => v.w.toLowerCase() === en.toLowerCase())
  function save() {
    p.addVocab({ w: en, m: [e.bangla, e.meaning].filter(Boolean).join(' - '), s: sentence || e.examples[0]?.en || '' })
    toast('Saved to your notebook', 'good')
  }
  return (
    <div className="stack-s">
      <div className="card soft stack-s">
        <div className="row between"><div><div className="h2" style={{ margin: 0 }}>{en}</div>{(e.phonetic || e.partOfSpeech) && <div className="small muted">{e.phonetic} {e.partOfSpeech && <span className="tag">{e.partOfSpeech}</span>}</div>}</div>
          <button className="icon-btn" aria-label="Hear it" onClick={() => speakEn(en, e.audio)}><Icon n="volume" size={20} /></button></div>
        {e.bangla && !bnQuery && <div><div className="tiny muted bold">BANGLA</div><div className="h3">{e.bangla}</div></div>}
        {e.meaning && <div><div className="tiny muted bold">MEANING</div><div className="small">{e.meaning}</div></div>}
      </div>
      {!!e.synonyms.length && <div><div className="tiny muted bold">SYNONYMS</div><div className="row wrap gap-s" style={{ marginTop: 4 }}>{e.synonyms.map((x) => onSearch ? <button key={x} className="tag tag-btn" onClick={() => onSearch(x)}>{x}</button> : <span key={x} className="tag">{x}</span>)}</div></div>}
      {!!e.examples.length && <div><div className="tiny muted bold">EXAMPLES</div><ul className="ex-list">{e.examples.map((x, i) => <li key={i} className="small">{x.en}</li>)}</ul></div>}
      <Btn kind={saved ? 'outline' : 'accent'} onClick={save} disabled={saved}>{saved ? 'Saved in your notebook' : 'Save word'}</Btn>
    </div>
  )
}
