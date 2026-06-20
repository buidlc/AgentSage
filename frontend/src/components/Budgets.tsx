import { useState, type FormEvent } from 'react'
import { useSage } from '../lib/store'
import { useI18n } from '../lib/i18n'
import { EXPENSE_CATEGORIES, byCategory, categoryColor, formatMoney } from '../lib/finance'

export default function Budgets() {
  const { state, setBudget } = useSage()
  const { t } = useI18n()
  const cur = state.profile.currency
  const spentMap = new Map(byCategory(state.transactions).map((c) => [c.category, c.amount]))
  const [cat, setCat] = useState('Food')
  const [limit, setLimit] = useState('')

  function add(e: FormEvent) {
    e.preventDefault()
    const n = parseFloat(limit)
    if (!n || n <= 0) return
    setBudget(cat, n)
    setLimit('')
  }

  return (
    <section>
      <header className="flex items-baseline justify-between">
        <h2 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
          <span className="text-brass">//</span> {t('budgets')}
        </h2>
        {state.budgets.length > 0 && (
          <span className="text-[11px] uppercase tracking-[0.16em] text-muted">
            {state.budgets.length}
          </span>
        )}
      </header>
      <div className="mt-4 space-y-4">
        {state.budgets.map((b) => {
          const spent = spentMap.get(b.category) ?? 0
          const pct = Math.min(100, Math.round((spent / b.limit) * 100))
          const over = spent > b.limit
          return (
            <div key={b.category}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-bone-dim">{b.category}</span>
                <span className="font-mono text-xs tabular text-muted">
                  {formatMoney(spent, cur)} / {formatMoney(b.limit, cur)}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${pct}%`, background: over ? 'var(--color-clay)' : categoryColor(b.category) }}
                />
              </div>
              <p className={`mt-1 text-xs ${over ? 'text-clay' : 'text-muted'}`}>
                {over
                  ? `${formatMoney(spent - b.limit, cur)} ${t('over')}`
                  : `${formatMoney(b.limit - spent, cur)} ${t('left')}`}
              </p>
            </div>
          )
        })}
      </div>
      <form onSubmit={add} className="mt-4 flex flex-wrap items-center gap-2">
        <select
          value={cat}
          onChange={(e) => setCat(e.target.value)}
          className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-bone-dim outline-none focus:border-brass/40"
        >
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c} className="bg-surface text-bone">
              {c}
            </option>
          ))}
        </select>
        <input
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
          inputMode="decimal"
          placeholder="0"
          className="w-20 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-bone outline-none focus:border-brass/40"
        />
        <button
          type="submit"
          className="rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-bg transition hover:bg-white/90"
        >
          {t('setBudget')}
        </button>
      </form>
    </section>
  )
}
