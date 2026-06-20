import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Budget, Entry, Profile, SageState, Transaction } from '../types'
import { currentMonth, emptyState } from './finance'

const KEY = 'agent-sage-state-v4'

function migrate(s: SageState): SageState {
  const firstOfMonth = `${currentMonth()}-01`
  let changed = false
  const transactions = s.transactions.map((t) => {
    if (t.type === 'income' && t.category === 'Salary' && t.date < firstOfMonth) {
      changed = true
      return { ...t, date: firstOfMonth }
    }
    return t
  })
  const entries = Array.isArray(s.entries) ? s.entries : []
  if (!Array.isArray(s.entries)) changed = true
  return changed ? { ...s, transactions, entries } : s
}

interface SageContextValue {
  state: SageState
  addTransaction: (t: Omit<Transaction, 'id'>) => void
  removeTransaction: (id: string) => void
  addEntry: (e: Omit<Entry, 'id'>) => void
  removeEntry: (id: string) => void
  clearData: (opts?: { scope?: string; what?: string; category?: string }) => void
  setBudget: (category: string, limit: number) => void
  updateProfile: (p: Partial<Profile>) => void
  importState: (s: SageState) => void
  reset: () => void
}

const SageContext = createContext<SageContextValue | null>(null)

function loadFor(key: string): SageState {
  try {
    const raw = localStorage.getItem(key)
    if (raw) return migrate(JSON.parse(raw) as SageState)
  } catch {}
  return emptyState()
}

export function SageProvider({ scope, children }: { scope: string; children: ReactNode }) {
  const storageKey = `${KEY}:${scope}`
  const [state, setState] = useState<SageState>(() => loadFor(storageKey))

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state))
    } catch {}
  }, [state, storageKey])

  const value: SageContextValue = {
    state,
    addTransaction: (t) =>
      setState((s) => ({
        ...s,
        transactions: [{ ...t, id: crypto.randomUUID() }, ...s.transactions],
      })),
    removeTransaction: (id) =>
      setState((s) => ({ ...s, transactions: s.transactions.filter((t) => t.id !== id) })),
    addEntry: (e) =>
      setState((s) => ({
        ...s,
        entries: [{ ...e, id: crypto.randomUUID() }, ...s.entries],
      })),
    removeEntry: (id) =>
      setState((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) })),
    clearData: (opts) =>
      setState((s) => {
        const scope = (opts?.scope ?? 'all').toLowerCase()
        const what = opts?.what?.toLowerCase()
        const cat = opts?.category

        if (scope === 'all' || scope === 'everything') {
          return { ...s, transactions: [], budgets: [], entries: [] }
        }

        if (scope === 'finance') {
          let transactions = s.transactions
          let budgets = s.budgets
          const matchCat = (c: string) => !cat || c.toLowerCase() === cat.toLowerCase()

          if (what === 'budgets') {
            budgets = cat ? budgets.filter((b) => !matchCat(b.category)) : []
          } else if (what === 'expenses') {
            transactions = transactions.filter((t) => !(t.type === 'expense' && matchCat(t.category)))
          } else if (what === 'income') {
            transactions = transactions.filter((t) => !(t.type === 'income' && matchCat(t.category)))
          } else if (cat) {
            transactions = transactions.filter((t) => !matchCat(t.category))
          } else {
            transactions = []
            budgets = []
          }
          return { ...s, transactions, budgets }
        }

        return { ...s, entries: s.entries.filter((e) => e.domain.toLowerCase() !== scope) }
      }),
    setBudget: (category, limit) =>
      setState((s) => {
        const exists = s.budgets.some((b) => b.category === category)
        const budgets: Budget[] = exists
          ? s.budgets.map((b) => (b.category === category ? { ...b, limit } : b))
          : [...s.budgets, { category, limit }]
        return { ...s, budgets: budgets.filter((b) => b.limit > 0) }
      }),
    updateProfile: (p) => setState((s) => ({ ...s, profile: { ...s.profile, ...p } })),
    importState: (next) =>
      setState((s) => ({
        profile: { ...s.profile, ...(next.profile ?? {}) },
        transactions: Array.isArray(next.transactions) ? next.transactions : s.transactions,
        budgets: Array.isArray(next.budgets) ? next.budgets : s.budgets,
        entries: Array.isArray(next.entries) ? next.entries : s.entries,
      })),
    reset: () => setState(emptyState()),
  }

  return <SageContext.Provider value={value}>{children}</SageContext.Provider>
}

export function useSage() {
  const ctx = useContext(SageContext)
  if (!ctx) throw new Error('useSage must be used within SageProvider')
  return ctx
}
