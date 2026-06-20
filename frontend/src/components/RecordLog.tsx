import type { Entry } from '../types'
import { useSage } from '../lib/store'

function dateLabel(d: string) {
  return new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export default function RecordLog({ entries, accent }: { entries: Entry[]; accent: string }) {
  const { removeEntry } = useSage()

  if (entries.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">
        Nothing here yet. Add your first entry above and Sage will start keeping track.
      </p>
    )
  }

  return (
    <ul className="space-y-2">
      {entries.map((e) => (
        <li
          key={e.id}
          className="group flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3"
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: accent }}
          />
          <span className="flex-1 text-sm text-bone-dim">{e.text}</span>
          {e.amount != null && (
            <span className="tabular text-sm text-bone">
              {e.amount}
              {e.unit ? ` ${e.unit}` : ''}
            </span>
          )}
          <span className="w-16 text-right text-xs text-muted">{dateLabel(e.date)}</span>
          <button
            onClick={() => removeEntry(e.id)}
            className="text-xs text-muted opacity-0 transition group-hover:opacity-100 hover:text-clay"
          >
            remove
          </button>
        </li>
      ))}
    </ul>
  )
}
