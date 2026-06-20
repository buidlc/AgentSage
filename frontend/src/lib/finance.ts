import type { Entry, SageState, Transaction, TxType } from '../types'

export const EXPENSE_CATEGORIES = [
  'Housing',
  'Food',
  'Transport',
  'Health',
  'Shopping',
  'Entertainment',
  'Bills',
  'Other',
]

export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Investments', 'Other']

export const COUNTRIES = [
  { name: 'United States', currency: 'USD' },
  { name: 'United Kingdom', currency: 'GBP' },
  { name: 'Germany', currency: 'EUR' },
  { name: 'Nigeria', currency: 'NGN' },
  { name: 'India', currency: 'INR' },
  { name: 'Canada', currency: 'CAD' },
  { name: 'Australia', currency: 'AUD' },
  { name: 'United Arab Emirates', currency: 'AED' },
  { name: 'Japan', currency: 'JPY' },
]

const TONES: Record<string, string> = {
  Housing: '#e8b24a',
  Food: '#5fd08a',
  Transport: '#4fd0c0',
  Health: '#6fa8ff',
  Shopping: '#ef6f6c',
  Entertainment: '#c08cf5',
  Bills: '#f0c674',
  Salary: '#5fd08a',
  Freelance: '#4fd0c0',
  Investments: '#e8b24a',
  Other: '#8b94a0',
}

export function categoryColor(c: string) {
  return TONES[c] ?? '#8b94a0'
}

export function formatMoney(amount: number, currency = 'USD', precise = false) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: precise ? 2 : 0,
  }).format(amount)
}

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

export function currentMonth() {
  return ymd(new Date()).slice(0, 7)
}

export function monthLabel(month = currentMonth()) {
  const [y, m] = month.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}

export function isSavingEntry(e: Entry): boolean {
  return e.domain === 'finance' && /^\s*saved\b/i.test(e.text)
}

function savedValue(e: Entry): number {
  if (typeof e.amount === 'number' && Number.isFinite(e.amount)) return e.amount
  const m = e.text.match(/(\d[\d,]*\.?\d*)/)
  return m ? parseFloat(m[1].replace(/,/g, '')) : 0
}

function savingsIn(entries: Entry[], inRange: (date: string) => boolean): number {
  return entries.reduce((sum, e) => (isSavingEntry(e) && inRange(e.date) ? sum + savedValue(e) : sum), 0)
}

export function summarize(txs: Transaction[], month = currentMonth(), entries: Entry[] = []) {
  const inMonth = txs.filter((t) => t.date.startsWith(month))
  const income = inMonth.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0)
  const expense = inMonth.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0)
  const net = income - expense
  const savings = savingsIn(entries, (d) => d.startsWith(month))
  const available = income - savings - expense
  const savingsRate = income > 0 ? Math.max(0, Math.round((savings / income) * 100)) : 0
  return { income, expense, net, savings, available, savingsRate, count: inMonth.length }
}

export function byCategory(txs: Transaction[], month = currentMonth()) {
  const inMonth = txs.filter((t) => t.type === 'expense' && t.date.startsWith(month))
  const map = new Map<string, number>()
  for (const t of inMonth) map.set(t.category, (map.get(t.category) ?? 0) + t.amount)
  return [...map.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
}

export type Granularity = 'week' | 'month' | 'year'

export interface Period {
  gran: Granularity
  start: string // ymd, inclusive
  end: string // ymd, exclusive
  label: string
}

function addDays(d: Date, n: number) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

function startOfWeek(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (x.getDay() + 6) % 7 // Monday = 0
  return addDays(x, -dow)
}

export function periodFor(gran: Granularity, anchor: Date): Period {
  if (gran === 'week') {
    const s = startOfWeek(anchor)
    const last = addDays(s, 6)
    const sameMonth = s.getMonth() === last.getMonth()
    const left = s.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const right = last.toLocaleDateString(
      'en-US',
      sameMonth ? { day: 'numeric' } : { month: 'short', day: 'numeric' },
    )
    return { gran, start: ymd(s), end: ymd(addDays(s, 7)), label: `${left} – ${right}` }
  }
  if (gran === 'year') {
    const y = anchor.getFullYear()
    return { gran, start: ymd(new Date(y, 0, 1)), end: ymd(new Date(y + 1, 0, 1)), label: String(y) }
  }
  const s = new Date(anchor.getFullYear(), anchor.getMonth(), 1)
  const e = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1)
  return {
    gran,
    start: ymd(s),
    end: ymd(e),
    label: s.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  }
}

export function shiftAnchor(gran: Granularity, anchor: Date, dir: number): Date {
  if (gran === 'week') return addDays(anchor, 7 * dir)
  if (gran === 'year') return new Date(anchor.getFullYear() + dir, 0, 1)
  return new Date(anchor.getFullYear(), anchor.getMonth() + dir, 1)
}

export function summarizeRange(txs: Transaction[], start: string, end: string, entries: Entry[] = []) {
  const within = txs.filter((t) => t.date >= start && t.date < end)
  const income = within.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0)
  const expense = within.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0)
  const net = income - expense
  const savings = savingsIn(entries, (d) => d >= start && d < end)
  const available = income - savings - expense
  const savingsRate = income > 0 ? Math.max(0, Math.round((savings / income) * 100)) : 0
  return { income, expense, net, savings, available, savingsRate, count: within.length }
}

export function byCategoryRange(txs: Transaction[], start: string, end: string) {
  const within = txs.filter((t) => t.type === 'expense' && t.date >= start && t.date < end)
  const map = new Map<string, number>()
  for (const t of within) map.set(t.category, (map.get(t.category) ?? 0) + t.amount)
  return [...map.entries()]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount)
}

export interface HistoryBucket extends Period {
  income: number
  expense: number
  net: number
  count: number
  short: string
  current: boolean
}

export function periodHistory(
  txs: Transaction[],
  gran: Granularity,
  anchor: Date,
  count: number,
): HistoryBucket[] {
  const todayYmd = ymd(new Date())
  const out: HistoryBucket[] = []
  for (let i = count - 1; i >= 0; i--) {
    const p = periodFor(gran, shiftAnchor(gran, anchor, -i))
    const s = summarizeRange(txs, p.start, p.end)
    const d = new Date(`${p.start}T00:00:00`)
    const short =
      gran === 'week'
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : gran === 'year'
          ? p.label
          : d.toLocaleDateString('en-US', { month: 'short' })
    out.push({ ...p, ...s, short, current: p.start <= todayYmd && todayYmd < p.end })
  }
  return out
}

const CATEGORY_HINTS: Record<string, string> = {
  lunch: 'Food', dinner: 'Food', breakfast: 'Food', food: 'Food', coffee: 'Food',
  grocery: 'Food', groceries: 'Food', restaurant: 'Food', snack: 'Food',
  uber: 'Transport', taxi: 'Transport', fuel: 'Transport', gas: 'Transport',
  transport: 'Transport', bus: 'Transport', train: 'Transport', flight: 'Transport',
  rent: 'Housing', mortgage: 'Housing', housing: 'Housing',
  netflix: 'Entertainment', movie: 'Entertainment', cinema: 'Entertainment',
  game: 'Entertainment', spotify: 'Entertainment',
  electricity: 'Bills', water: 'Bills', internet: 'Bills', phone: 'Bills', bill: 'Bills',
  doctor: 'Health', pharmacy: 'Health', gym: 'Health', health: 'Health', medicine: 'Health',
  clothes: 'Shopping', shopping: 'Shopping', amazon: 'Shopping', shoes: 'Shopping',
  salary: 'Salary', freelance: 'Freelance', invoice: 'Freelance', dividend: 'Investments',
}

const INCOME_WORDS = [
  'earned', 'salary', 'paid', 'income', 'received', 'got paid',
  'freelance', 'invoice', 'dividend', 'refund', 'bonus',
]

export function parseTransaction(text: string): Omit<Transaction, 'id' | 'date'> {
  const lower = text.toLowerCase()
  const amountMatch = lower.match(/(\d+(?:[.,]\d+)?)/)
  const amount = amountMatch ? parseFloat(amountMatch[1].replace(',', '.')) : 0
  const type: TxType = INCOME_WORDS.some((w) => lower.includes(w)) ? 'income' : 'expense'
  let category = 'Other'
  for (const [k, v] of Object.entries(CATEGORY_HINTS)) {
    if (lower.includes(k)) {
      category = v
      break
    }
  }
  return { type, amount, category, note: text.trim() }
}

export function emptyState(): SageState {
  return {
    profile: { name: '', country: 'United States', currency: 'USD', monthlyIncome: 0 },
    transactions: [],
    budgets: [],
    entries: [],
  }
}
