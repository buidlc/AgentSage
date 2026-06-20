import { useSage } from '../lib/store'
import { entriesFor, summarizeDomain, type Domain } from '../lib/domains'
import { ymd } from '../lib/finance'
import LogBar from './LogBar'
import RecordLog from './RecordLog'

function relative(date: string): string {
  const today = ymd(new Date())
  if (date === today) return 'today'
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (date === ymd(y)) return 'yesterday'
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-4 py-3">
      <div className="text-[10px] uppercase tracking-[0.18em] text-muted">{label}</div>
      <div className="mt-1 tabular text-lg text-bone">{value}</div>
    </div>
  )
}

export default function DomainView({ domain }: { domain: Domain }) {
  const { state } = useSage()
  const entries = entriesFor(state.entries, domain.id)
  const sum = summarizeDomain(state.entries, domain.id)

  return (
    <section>
      <header className="mb-5">
        <h2 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
          <span style={{ color: domain.accent }}>//</span> {domain.label}
        </h2>
        <p className="mt-2 text-sm text-muted">{domain.tagline}</p>
      </header>

      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Logged" value={String(sum.total)} />
        <Stat label="This month" value={String(sum.thisMonth)} />
        <Stat label="Last" value={sum.lastDate ? relative(sum.lastDate) : 'none yet'} />
      </div>

      <LogBar domain={domain} />

      <div className="mt-5">
        <RecordLog entries={entries} accent={domain.accent} />
      </div>
    </section>
  )
}
