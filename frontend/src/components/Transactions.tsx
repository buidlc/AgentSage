import { useState, type FormEvent } from 'react'
import { useSage } from '../lib/store'
import { useI18n } from '../lib/i18n'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  categoryColor,
  formatMoney,
  parseTransaction,
  ymd,
} from '../lib/finance'
import type { TxType } from '../types'

const today = () => ymd(new Date())

export default function Transactions() {
  const { state, addTransaction, removeTransaction } = useSage()
  const { t } = useI18n()
  const cur = state.profile.currency

  const [text, setText] = useState('')
  const [typeOverride, setTypeOverride] = useState<TxType | null>(null)
  const [catOverride, setCatOverride] = useState<string | null>(null)

  const parsed = parseTransaction(text)
  const type = typeOverride ?? parsed.type
  const category = catOverride ?? parsed.category
  const amount = parsed.amount
  const cats = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES

  function submit(e?: FormEvent) {
    e?.preventDefault()
    if (!amount || amount <= 0) return
    addTransaction({ type, amount, category, note: text.trim() || category, date: today() })
    setText('')
    setTypeOverride(null)
    setCatOverride(null)
  }

  const recent = state.transactions.slice(0, 40)

  return (
    <section>
      <header className="flex items-baseline justify-between">
        <h2 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
          <span className="text-brass">//</span> {t('activity')}
        </h2>
        <span className="text-[11px] uppercase tracking-[0.16em] text-muted">
          {state.transactions.length} {t('entries')}
        </span>
      </header>

      <form onSubmit={submit} className="mt-4">
        <div className="flex items-center gap-2 rounded-xl border border-line bg-surface/60 px-3 py-2 transition focus-within:border-brass/40">
          <span className="select-none text-brass">{'>'}</span>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('txPlaceholder')}
            className="min-w-0 flex-1 bg-transparent text-sm text-bone outline-none placeholder:text-muted"
          />
          <button
            type="submit"
            disabled={!amount}
            className="shrink-0 rounded-lg bg-white px-3.5 py-1.5 text-sm font-medium text-bg transition enabled:hover:bg-white/90 disabled:opacity-40"
          >
            {t('add')}
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-line p-0.5">
            <button
              type="button"
              onClick={() => setTypeOverride('expense')}
              className={`rounded-md px-2.5 py-1 transition ${
                type === 'expense' ? 'bg-clay/15 text-clay' : 'text-muted hover:text-bone-dim'
              }`}
            >
              {t('expense')}
            </button>
            <button
              type="button"
              onClick={() => setTypeOverride('income')}
              className={`rounded-md px-2.5 py-1 transition ${
                type === 'income' ? 'bg-sage/15 text-sage' : 'text-muted hover:text-bone-dim'
              }`}
            >
              {t('incomeType')}
            </button>
          </div>
          <select
            value={category}
            onChange={(e) => setCatOverride(e.target.value)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-bone-dim outline-none focus:border-brass/40"
          >
            {cats.map((c) => (
              <option key={c} value={c} className="bg-surface text-bone">
                {c}
              </option>
            ))}
          </select>
          {amount > 0 && (
            <span className="text-muted">
              {t('reads')}: <span className="text-bone-dim">{formatMoney(amount, cur)}</span>
            </span>
          )}
        </div>
      </form>

      <ul className="mt-4 max-h-80 space-y-0.5 overflow-y-auto">
        {recent.length === 0 && <li className="py-6 text-sm text-muted">{t('noTx')}</li>}
        {recent.map((tx) => (
          <li key={tx.id} className="group flex items-center gap-3 rounded-lg px-1 py-2.5 transition hover:bg-surface/40">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
              style={{ background: categoryColor(tx.category) }}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-bone">{tx.note}</p>
              <p className="text-xs text-muted">
                {tx.category} · {tx.date}
              </p>
            </div>
            <span
              className={`shrink-0 text-sm tabular ${
                tx.type === 'income' ? 'text-sage' : 'text-clay'
              }`}
            >
              {tx.type === 'income' ? '+' : '−'}
              {formatMoney(tx.amount, cur)}
            </span>
            <button
              onClick={() => removeTransaction(tx.id)}
              aria-label="Remove"
              className="shrink-0 px-1 text-muted opacity-0 transition hover:text-clay group-hover:opacity-100"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
