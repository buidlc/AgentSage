import { useState } from 'react'
import { useSage } from '../lib/store'
import { usePeriod } from '../lib/period'
import { useI18n } from '../lib/i18n'
import { byCategoryRange, categoryColor, formatMoney, summarizeRange } from '../lib/finance'

export default function SpendByCategory() {
  const { state } = useSage()
  const { period } = usePeriod()
  const { t } = useI18n()
  const cur = state.profile.currency
  const cats = byCategoryRange(state.transactions, period.start, period.end)
  const total = summarizeRange(state.transactions, period.start, period.end).expense
  const [active, setActive] = useState<number | null>(null)

  if (cats.length === 0 || total <= 0) return null

  const r = 46
  const C = 2 * Math.PI * r
  const gap = 2.5
  let acc = 0
  const segs = cats.map((c) => {
    const arc = (c.amount / total) * C
    const seg = { ...c, arc, offset: acc }
    acc += arc
    return seg
  })

  const shown = active != null ? cats[active] : null
  const centerValue = shown ? shown.amount : total
  const centerLabel = shown ? shown.category : t('spent')
  const centerPct = shown ? Math.round((shown.amount / total) * 100) : null

  return (
    <section>
      <header className="flex items-baseline justify-between">
        <h2 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
          <span className="text-brass">//</span> {t('whereItGoes')}
        </h2>
        <span className="text-[11px] uppercase tracking-[0.16em] text-muted">
          {cats.length} {cats.length === 1 ? 'category' : 'categories'}
        </span>
      </header>

      <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row sm:items-center sm:gap-7">
        <div
          className="relative h-44 w-44 shrink-0"
          onMouseLeave={() => setActive(null)}
        >
          <svg viewBox="0 0 120 120" className="h-full w-full">
            <g transform="rotate(-90 60 60)">
              <circle cx="60" cy="60" r={r} fill="none" stroke="#1b211e" strokeWidth="13" />
              {segs.map((s, i) => (
                <circle
                  key={s.category}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="none"
                  stroke={categoryColor(s.category)}
                  strokeWidth={active === i ? 16 : 13}
                  strokeDasharray={`${Math.max(0.5, s.arc - gap)} ${C - s.arc + gap}`}
                  strokeDashoffset={-s.offset}
                  onMouseEnter={() => setActive(i)}
                  style={{
                    opacity: active == null || active === i ? 1 : 0.28,
                    transition: 'opacity 0.25s ease, stroke-width 0.2s ease',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </g>
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-display text-2xl leading-none text-bone tabular">
              {formatMoney(centerValue, cur)}
            </span>
            <span className="mt-1 max-w-[7rem] truncate text-[11px] uppercase tracking-[0.16em] text-muted">
              {centerLabel}
            </span>
            {centerPct != null && (
              <span className="mt-0.5 font-mono text-xs text-brass-soft tabular">{centerPct}%</span>
            )}
          </div>
        </div>

        <ul className="w-full min-w-0 flex-1 space-y-0.5">
          {segs.map((s, i) => {
            const pct = Math.round((s.amount / total) * 100)
            return (
              <li
                key={s.category}
                onMouseEnter={() => setActive(i)}
                onMouseLeave={() => setActive(null)}
                className={`flex items-center gap-3 rounded-lg px-2 py-1.5 transition ${
                  active === i ? 'bg-surface-2' : ''
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-[3px]"
                  style={{ background: categoryColor(s.category) }}
                />
                <span className="min-w-0 flex-1 truncate text-sm text-bone-dim">{s.category}</span>
                <span className="font-mono text-sm tabular text-bone">
                  {formatMoney(s.amount, cur)}
                </span>
                <span className="w-9 shrink-0 text-right font-mono text-xs tabular text-muted">
                  {pct}%
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
