/** The 150-day plan as 150 squares, a week per column. It is the Fluently mark: used on the index page and the home screen. */
export function Trail({ done, today, label }: { done: (day: number) => boolean; today?: number; label: string }) {
  return (
    <div className="trail" role="img" aria-label={label}>
      {Array.from({ length: 150 }, (_, i) => <i key={i} className={`${done(i + 1) ? 'on' : ''} ${today === i + 1 ? 'now' : ''}`} />)}
    </div>
  )
}
