import { useMemo } from 'react'
import { useSage } from '../lib/store'
import { usePeriod } from '../lib/period'
import { useI18n } from '../lib/i18n'
import { formatMoney, periodFor, periodHistory, shiftAnchor, type Granularity } from '../lib/finance'

const COUNT: Record<Granularity, number> = { week: 8, month: 6, year: 4 }
const GRANS: { key: Granularity; labelKey: string }[] = [
  { key: 'week', labelKey: 'histWeek' },
  { key: 'month', labelKey: 'histMonth' },
  { key: 'year', labelKey: 'histYear' },
]

const VALUE_H = 18
const TRACK_H = 84
const MAX_BAR = TRACK_H / 2 - 6

export default function History() {
  const { state } = useSage()
  const { gran, setGran, period, prev, next, goTo, canNext } = usePeriod()
  const { t } = useI18n()
  const cur = state.profile.currency

  const earliestStart = useMemo(() => {
    if (!state.transactions.length) return null
    const min = state.transactions.reduce(
      (m, t) => (t.date < m ? t.date : m),
      state.transactions[0].date,
    )
    return periodFor(gran, new Date(min + 'T00:00:00')).start
  }, [state.transactions, gran])

  const buckets = useMemo(() => {
    const all = periodHistory(
      state.transactions,
      gran,
      new Date(period.start + 'T00:00:00'),
      COUNT[gran],
    )
    return all.filter((b) => !earliestStart || b.start >= earliestStart || b.start === period.start)
  }, [state.transactions, gran, period.start, earliestStart])

  const maxAbs = Math.max(1, ...buckets.map((b) => Math.abs(b.net)))
  const canPrev = !earliestStart || period.start > earliestStart

  const options = useMemo(() => {
    const todayStart = periodFor(gran, new Date()).start
    const start = earliestStart && earliestStart < todayStart ? earliestStart : todayStart
    const list: { start: string; label: string }[] = []
    let d = new Date(start + 'T00:00:00')
    for (let i = 0; i < 600; i++) {
      const p = periodFor(gran, d)
      if (p.start > todayStart) break
      list.push({ start: p.start, label: p.label })
      d = shiftAnchor(gran, d, 1)
    }
    return list.reverse()
  }, [gran, earliestStart])

  return (
    <section>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
          <span className="text-brass">//</span> {t('histTitle')}
        </h2>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-line p-0.5 text-xs">
            {GRANS.map((g) => (
              <button
                key={g.key}
                onClick={() => setGran(g.key)}
                className={`rounded-md px-2.5 py-1 transition ${
                  gran === g.key ? 'bg-surface-2 text-bone' : 'text-muted hover:text-bone-dim'
                }`}
              >
                {t(g.labelKey)}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={prev}
              disabled={!canPrev}
              aria-label="Previous"
              className="rounded-md border border-line px-2 py-1 text-sm text-bone-dim transition enabled:hover:bg-surface-2 disabled:opacity-30"
            >
              ‹
            </button>
            <select
              value={period.start}
              onChange={(e) => goTo(new Date(e.target.value + 'T00:00:00'))}
              aria-label="Select period"
              className="min-w-[8rem] cursor-pointer appearance-none rounded-md border border-line bg-surface px-3 py-1 text-center text-xs tabular text-bone-dim outline-none transition hover:bg-surface-2 focus:border-brass/40"
            >
              {options.map((o) => (
                <option key={o.start} value={o.start} className="bg-surface text-bone">
                  {o.label}
                </option>
              ))}
            </select>
            <button
              onClick={next}
              disabled={!canNext}
              aria-label="Next"
              className="rounded-md border border-line px-2 py-1 text-sm text-bone-dim transition enabled:hover:bg-surface-2 disabled:opacity-30"
            >
              ›
            </button>
          </div>
        </div>
      </header>

      <div className="relative mt-5">
        <div
          className="pointer-events-none absolute inset-x-0 h-px bg-line"
          style={{ top: VALUE_H + TRACK_H / 2 }}
        />
        <div className="flex items-end justify-center gap-1">
          {buckets.map((b) => {
            const selected = b.start === period.start
            const up = b.net >= 0
            const empty = b.net === 0
            const h = empty ? 0 : Math.max(4, (Math.abs(b.net) / maxAbs) * MAX_BAR)
            return (
              <button
                key={b.start}
                onClick={() => goTo(new Date(b.start + 'T00:00:00'))}
                className="group flex max-w-[92px] flex-1 flex-col items-center outline-none"
                title={`${b.label} · ${b.count} entries · net ${up ? '+' : '−'}${formatMoney(
                  Math.abs(b.net),
                  cur,
                )}`}
              >
                <span
                  className={`flex items-end text-[10px] tabular transition ${
                    selected
                      ? 'text-bone opacity-100'
                      : 'text-bone-dim opacity-0 group-hover:opacity-100'
                  }`}
                  style={{ height: VALUE_H }}
                >
                  {empty ? '' : `${up ? '+' : '−'}${formatMoney(Math.abs(b.net), cur)}`}
                </span>

                <div className="relative w-full" style={{ height: TRACK_H }}>
                  {empty ? (
                    <span className="absolute left-1/2 top-1/2 h-1 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-line" />
                  ) : up ? (
                    <span
                      className="absolute bottom-1/2 left-1/2 w-7 -translate-x-1/2 rounded-t-[3px] transition-[height,opacity] duration-500 sm:w-9"
                      style={{ height: h, background: 'var(--color-sage)', opacity: selected ? 1 : 0.45 }}
                    />
                  ) : (
                    <span
                      className="absolute left-1/2 top-1/2 w-7 -translate-x-1/2 rounded-b-[3px] transition-[height,opacity] duration-500 sm:w-9"
                      style={{ height: h, background: 'var(--color-clay)', opacity: selected ? 1 : 0.45 }}
                    />
                  )}
                </div>

                <span
                  className={`mt-2 text-[10px] uppercase tracking-[0.14em] transition ${
                    selected ? 'text-brass' : 'text-muted group-hover:text-bone-dim'
                  }`}
                >
                  {b.short}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
