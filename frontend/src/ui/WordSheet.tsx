import { useEffect, useState } from 'react'
import { Entry, lookupWord, speakEn } from '../lib/vocab'
import { Sheet, Skeleton } from './kit'
import { WordCard } from './WordCard'

/** Tap any word -> Bangla, meaning, synonyms, examples, and save it. Reused by Reading, Listening and Writing. */
export function WordSheet({ word, onClose, sentence }: { word: string | null; onClose: () => void; sentence?: string }) {
  const [d, setD] = useState<Entry | null>(null), [err, setErr] = useState(''), [q, setQ] = useState<string | null>(null)
  useEffect(() => { setQ(word) }, [word])
  useEffect(() => {
    setD(null); setErr('')
    if (!q) return
    let live = true
    lookupWord(q).then((j) => live && setD(j)).catch((e) => live && setErr(e?.message || 'Could not look this word up. Try again.'))
    return () => { live = false }
  }, [q])
  void speakEn
  return (
    <Sheet open={!!word} onClose={onClose} title={q || word || ''}>
      {!d && !err && <div className="stack-s"><Skeleton h={16} w="40%" /><Skeleton h={14} /><Skeleton h={14} w="70%" /></div>}
      {err && <div className="err">{err}</div>}
      {d && <WordCard e={d} onSearch={setQ} sentence={sentence} />}
    </Sheet>
  )
}
