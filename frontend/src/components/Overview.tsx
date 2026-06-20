import { useSage } from '../lib/store'
import { usePeriod } from '../lib/period'
import { useI18n } from '../lib/i18n'
import { formatMoney, summarizeRange } from '../lib/finance'
import { useCountUp } from '../lib/useCountUp'
import Sparkline from './Sparkline'

function Stat({
  label,
  value,
  tone,
}: {
  label: string
  value: string
  tone?: 'sage' | 'clay' | 'brass'
}) {
  const color =
    tone === 'sage'
      ? 'text-sage'
      : tone === 'clay'
        ? 'text-clay'
        : tone === 'brass'
          ? 'text-brass'
          : 'text-bone'
  return (
    <div>
      <p className="text-[10px] uppercase tracking-[0.2em] text-muted">{label}</p>
      <p className={`mt-1.5 text-lg tabular ${color}`}>{value}</p>
    </div>
  )
}

export default function Overview() {
  const { state } = useSage()
  const { period } = usePeriod()
  const { t } = useI18n()
  const s = summarizeRange(state.transactions, period.start, period.end, state.entries)
  const cur = state.profile.currency
  const net = useCountUp(s.net)
  const up = s.net >= 0

  const periodTx = state.transactions
    .filter((tx) => tx.date >= period.start && tx.date < period.end)
    .slice()
    .sort((a, b) => (a.date < b.date ? -1 : 1))
  let bal = 0
  const series = [0]
  for (const tx of periodTx) {
    bal += tx.type === 'income' ? tx.amount : -tx.amount
    series.push(bal)
  }

  const base = s.income > 0 ? s.income : s.expense + s.savings
  const spentPct = base > 0 ? Math.min(100, Math.round((s.expense / base) * 100)) : 0
  const savedPct = base > 0 ? Math.min(100 - spentPct, Math.round((s.savings / base) * 100)) : 0
  const freePct = Math.max(0, 100 - spentPct - savedPct)

  return (
    <section>
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-[0.22em] text-brass">
            SAGE<span className="text-muted">//</span>NET
            <span className="text-muted"> · {period.label}</span>
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span
              className={`text-5xl font-semibold leading-none tabular sm:text-6xl ${
                up ? 'text-bone' : 'text-clay'
              }`}
            >
              {formatMoney(net, cur)}
            </span>
            <span className={`text-2xl leading-none ${up ? 'text-sage' : 'text-clay'}`}>
              {up ? '▲' : '▼'}
            </span>
          </div>
        </div>
        <div className="hidden shrink-0 sm:block">
          <Sparkline values={series} color={up ? 'var(--color-sage)' : 'var(--color-clay)'} />
          <p className="mt-1 text-right text-[10px] uppercase tracking-[0.18em] text-muted">
            {t(period.gran === 'week' ? 'histWeek' : period.gran === 'year' ? 'histYear' : 'histMonth')}{' '}
            {t('netSuffix')}
          </p>
        </div>
      </div>

      <div className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <Stat label={t('income')} value={`+${formatMoney(s.income, cur)}`} tone="sage" />
        <Stat label={t('spent')} value={`−${formatMoney(s.expense, cur)}`} tone="clay" />
        <Stat label={t('savingsRate')} value={`${s.savingsRate}%`} tone="brass" />
        <Stat
          label={t('available')}
          value={formatMoney(s.available, cur)}
          tone={s.available < 0 ? 'clay' : undefined}
        />
      </div>

      <div className="mt-5 flex h-1.5 overflow-hidden rounded-full bg-line">
        <div
          className="h-full transition-[width] duration-700"
          style={{ width: `${spentPct}%`, background: 'var(--color-clay)' }}
        />
        <div
          className="h-full transition-[width] duration-700"
          style={{ width: `${savedPct}%`, background: '#e8b24a' }}
        />
        <div
          className="h-full transition-[width] duration-700"
          style={{ width: `${freePct}%`, background: 'var(--color-sage)', opacity: 0.7 }}
        />
      </div>
    </section>
  )
}
