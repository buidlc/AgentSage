import { DOMAINS } from '../lib/domains'

export default function DomainNav({
  selected,
  onSelect,
}: {
  selected: string
  onSelect: (id: string) => void
}) {
  return (
    <nav className="flex flex-wrap gap-2">
      {DOMAINS.map((d) => {
        const active = d.id === selected
        return (
          <button
            key={d.id}
            onClick={() => onSelect(d.id)}
            className={
              active
                ? 'rounded-full bg-white px-4 py-2 text-xs font-medium text-bg transition'
                : 'rounded-full border border-line px-4 py-2 text-xs text-bone-dim transition hover:bg-surface-2'
            }
          >
            {d.label}
          </button>
        )
      })}
    </nav>
  )
}
