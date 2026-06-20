import type { Entry, SageState, Transaction } from './types'

export const EXPENSE_CATEGORIES = [
  'Housing', 'Food', 'Transport', 'Health', 'Shopping', 'Entertainment', 'Bills', 'Other',
]
export const INCOME_CATEGORIES = ['Salary', 'Freelance', 'Investments', 'Other']

export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`
}

export function currentMonth(): string {
  return ymd(new Date()).slice(0, 7)
}

function isSavingEntry(e: Entry): boolean {
  return e.domain === 'finance' && /^\s*saved\b/i.test(e.text)
}

function savedValue(e: Entry): number {
  if (typeof e.amount === 'number' && Number.isFinite(e.amount)) return e.amount
  const m = e.text.match(/(\d[\d,]*\.?\d*)/)
  return m ? parseFloat(m[1].replace(/,/g, '')) : 0
}

export function summarize(txs: Transaction[], month = currentMonth(), entries: Entry[] = []) {
  const inMonth = txs.filter((t) => t.date.startsWith(month))
  const income = inMonth.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0)
  const expense = inMonth.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0)
  const net = income - expense
  const savings = entries
    .filter((e) => isSavingEntry(e) && e.date.startsWith(month))
    .reduce((a, e) => a + savedValue(e), 0)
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

export function money(n: number, currency = 'USD') {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n)
  } catch {
    return `${currency} ${Math.round(n)}`
  }
}

export interface SageAction {
  type: 'set_budget' | 'add_transaction' | 'add_entry' | 'clear_data'
  category?: string
  limit?: number
  txType?: 'expense' | 'income'
  amount?: number
  note?: string
  domain?: string
  text?: string
  unit?: string
  scope?: string
  what?: string
}

const ACTION_TYPES = new Set(['set_budget', 'add_transaction', 'add_entry', 'clear_data'])

function pushValid(out: SageAction[], parsed: any) {
  const list = Array.isArray(parsed) ? parsed : [parsed]
  for (const a of list) {
    if (a && typeof a === 'object' && ACTION_TYPES.has(a.type)) out.push(a)
  }
}

function jsonSpans(text: string): { raw: string; start: number; end: number }[] {
  const spans: { raw: string; start: number; end: number }[] = []
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch !== '{' && ch !== '[') continue
    const close = ch === '{' ? '}' : ']'
    let depth = 0
    let inStr = false
    let esc = false
    for (let j = i; j < text.length; j++) {
      const c = text[j]
      if (inStr) {
        if (esc) esc = false
        else if (c === '\\') esc = true
        else if (c === '"') inStr = false
      } else if (c === '"') inStr = true
      else if (c === ch) depth++
      else if (c === close) {
        depth--
        if (depth === 0) {
          spans.push({ raw: text.slice(i, j + 1), start: i, end: j + 1 })
          i = j
          break
        }
      }
    }
  }
  return spans
}

export function parseActions(full: string): SageAction[] {
  const out: SageAction[] = []
  const re = /<actions>([\s\S]*?)<\/actions>/gi
  let m: RegExpExecArray | null
  let hadTagged = false
  while ((m = re.exec(full)) !== null) {
    hadTagged = true
    const raw = m[1].trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
    try {
      pushValid(out, JSON.parse(raw))
    } catch {}
  }
  if (out.length) return out

  if (!hadTagged) {
    for (const span of jsonSpans(full)) {
      if (!/"type"\s*:/.test(span.raw)) continue
      try {
        pushValid(out, JSON.parse(span.raw))
      } catch {}
    }
  }
  return out
}

export function cleanReply(text: string): string {
  let out = text
  const tag = out.search(/<(?:actions|next|suggestions)\b/i)
  if (tag !== -1) out = out.slice(0, tag)
  const machine = out.search(/<[a-z][\w-]*>\s*[[{]/i)
  if (machine !== -1) out = out.slice(0, machine)
  out = out.replace(/```[\s\S]*?```/g, '').replace(/```[a-z]*\s*$/i, '')
  const spans = jsonSpans(out).filter((s) => /"type"\s*:/.test(s.raw))
  for (let i = spans.length - 1; i >= 0; i--) {
    out = out.slice(0, spans[i].start) + out.slice(spans[i].end)
  }
  out = out.replace(/^[ \t]*(json|javascript|js)[ \t]*$/gim, '')
  return out.replace(/\n{3,}/g, '\n\n').trim()
}

export function looksLikeInstruction(msg: string): boolean {
  const m = msg.toLowerCase()
  const verbs =
    /\b(log|record|add|set|save|track|spent|spend|paid|pay|bought|buy|earned|earn|received|got paid|delete|clear|remove|reset|wipe|budget)\b/
  if (!verbs.test(m)) return false
  const questionStart = /^\s*(how|what|why|when|where|which|who|should|can|could|would|is|are|do|does|did|am)\b/
  if (m.trim().endsWith('?') && questionStart.test(m)) return false
  return true
}

const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36)

const DOMAIN_LABELS: Record<string, string> = {
  finance: 'Finance',
  health: 'Health',
  fitness: 'Fitness',
  mind: 'Mind',
  notes: 'Notes',
}
const domainLabel = (d: string) => DOMAIN_LABELS[d] ?? d.charAt(0).toUpperCase() + d.slice(1)

export function applyActions(
  state: SageState,
  actions: SageAction[],
  opts: { userMsg?: string; activeDomain?: string } = {},
): { state: SageState; applied: string[] } {
  if (opts.userMsg && !looksLikeInstruction(opts.userMsg)) {
    return { state, applied: [] }
  }
  const active = (opts.activeDomain ?? 'finance').toLowerCase()
  const cur = state.profile.currency
  let transactions = state.transactions
  let budgets = state.budgets
  let entries = Array.isArray(state.entries) ? state.entries : []
  const applied: string[] = []

  for (const a of actions) {
    if (a.type === 'set_budget') {
      const category = String(a.category ?? '')
      const limit = Number(a.limit)
      if (EXPENSE_CATEGORIES.includes(category) && limit > 0) {
        const exists = budgets.some((b) => b.category === category)
        budgets = exists
          ? budgets.map((b) => (b.category === category ? { ...b, limit } : b))
          : [...budgets, { category, limit }]
        applied.push(`budget ${category} ${money(limit, cur)}`)
      }
    } else if (a.type === 'add_transaction') {
      const amount = Number(a.amount)
      const txType = a.txType === 'income' ? 'income' : 'expense'
      if (amount > 0) {
        const cats = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
        const category = cats.includes(String(a.category)) ? String(a.category) : 'Other'
        const note = a.note?.toString().trim() || category
        transactions = [
          { id: newId(), type: txType, amount, category, note, date: ymd(new Date()) },
          ...transactions,
        ]
        applied.push(`${txType === 'income' ? '+' : '-'}${money(amount, cur)} ${category}`)
      }
    } else if (a.type === 'add_entry') {
      const text = a.text?.toString().trim()
      const fallback = active === 'finance' ? 'notes' : active
      const domain = String(a.domain ?? fallback).toLowerCase()
      if (text) {
        const amount = Number(a.amount)
        const entry: Entry = {
          id: newId(),
          domain,
          text,
          date: ymd(new Date()),
          amount: Number.isFinite(amount) ? amount : undefined,
          unit: a.unit?.toString().trim() || undefined,
        }
        entries = [entry, ...entries]
        applied.push(`${domainLabel(domain)}: ${text}`)
      }
    } else if (a.type === 'clear_data') {
      const scope = String(a.scope ?? 'all').toLowerCase()
      const what = a.what?.toString().toLowerCase()
      const cat = a.category?.toString().trim()
      const matchCat = (c: string) => !cat || c.toLowerCase() === cat.toLowerCase()

      if (scope === 'all' || scope === 'everything') {
        transactions = []
        budgets = []
        entries = []
        applied.push('Cleared all data')
      } else if (scope === 'finance') {
        if (what === 'budgets') budgets = cat ? budgets.filter((b) => !matchCat(b.category)) : []
        else if (what === 'expenses')
          transactions = transactions.filter((t) => !(t.type === 'expense' && matchCat(t.category)))
        else if (what === 'income')
          transactions = transactions.filter((t) => !(t.type === 'income' && matchCat(t.category)))
        else if (cat) transactions = transactions.filter((t) => !matchCat(t.category))
        else {
          transactions = []
          budgets = []
        }
        const parts = [cat, what].filter(Boolean)
        applied.push(`Cleared ${parts.length ? parts.join(' ') : 'finance data'}`)
      } else {
        entries = entries.filter((e) => e.domain.toLowerCase() !== scope)
        applied.push(`Cleared ${domainLabel(scope)} data`)
      }
    }
  }

  return {
    state: { ...state, transactions, budgets: budgets.filter((b) => b.limit > 0), entries },
    applied,
  }
}

export function describeActions(
  state: SageState,
  actions: SageAction[],
  activeDomain = 'finance',
): { actions: SageAction[]; labels: string[]; isDelete: boolean } {
  const cur = state.profile.currency
  const valid: SageAction[] = []
  const labels: string[] = []
  for (const a of actions) {
    if (a.type === 'set_budget') {
      const category = String(a.category ?? '')
      const limit = Number(a.limit)
      if (EXPENSE_CATEGORIES.includes(category) && limit > 0) {
        valid.push(a)
        labels.push(`Budget ${category} ${money(limit, cur)}`)
      }
    } else if (a.type === 'add_transaction') {
      const amount = Number(a.amount)
      if (amount > 0) {
        const txType = a.txType === 'income' ? 'income' : 'expense'
        const cats = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
        const category = cats.includes(String(a.category)) ? String(a.category) : 'Other'
        valid.push(a)
        labels.push(`${txType === 'income' ? '+' : '-'}${money(amount, cur)} ${category}`)
      }
    } else if (a.type === 'add_entry') {
      const text = a.text?.toString().trim()
      if (text) {
        const fallback = activeDomain === 'finance' ? 'notes' : activeDomain
        const domain = String(a.domain ?? fallback).toLowerCase()
        valid.push(a)
        labels.push(`${domainLabel(domain)}: ${text}`)
      }
    } else if (a.type === 'clear_data') {
      const scope = String(a.scope ?? 'all').toLowerCase()
      const what = a.what?.toString().toLowerCase()
      const cat = a.category?.toString().trim()
      const parts = [cat, what].filter(Boolean)
      const target =
        scope === 'all' || scope === 'everything'
          ? 'all your data'
          : parts.length
            ? parts.join(' ')
            : scope === 'finance'
              ? 'finance data'
              : `${domainLabel(scope)} data`
      valid.push(a)
      labels.push(`Delete ${target}`)
    }
  }
  const isDelete = valid.length > 0 && valid.every((a) => a.type === 'clear_data')
  return { actions: valid, labels, isDelete }
}

export function summarizeEntries(entries: Entry[] = []) {
  const month = currentMonth()
  const byDomain = new Map<string, { total: number; thisMonth: number }>()
  for (const e of entries) {
    const d = e.domain.toLowerCase()
    const cur = byDomain.get(d) ?? { total: 0, thisMonth: 0 }
    cur.total += 1
    if (e.date.startsWith(month)) cur.thisMonth += 1
    byDomain.set(d, cur)
  }
  return byDomain
}
