export type Q = { question: string; options: string[] }
/** Multiple-choice list with big tap targets. `ans[i] === -1` means not answered. */
export function McqList({ qs, ans, offset, onPick, locked }: { qs: Q[]; ans: number[]; offset: number; onPick: (globalIndex: number, option: number) => void; locked?: boolean }) {
  return (
    <div className="stack-s">
      {qs.map((q, i) => {
        const g = offset + i
        return (
          <div key={g} className="card flat stack-s" role="radiogroup" aria-label={`Question ${g + 1}`}>
            <p><b>{g + 1}.</b> {q.question}</p>
            {q.options.map((o, k) => (
              <button key={k} type="button" role="radio" aria-checked={ans[g] === k} disabled={locked} className={`opt ${ans[g] === k ? 'sel' : ''}`} onClick={() => onPick(g, ans[g] === k ? -1 : k)}>
                <span className="optk">{'ABCD'[k]}</span><span>{o}</span>
              </button>
            ))}
          </div>
        )
      })}
    </div>
  )
}
