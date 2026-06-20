import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from './finance'

export interface Intent {
  type: 'add_transaction' | 'set_budget' | 'add_entry' | 'clear_data'
  txType?: 'expense' | 'income'
  amount?: number
  limit?: number
  category?: string
  note?: string
  domain?: string
  text?: string
  unit?: string
  scope?: string
  what?: string
}

const CATEGORY_HINTS: Record<string, string> = {
  lunch: 'Food', dinner: 'Food', breakfast: 'Food', food: 'Food', coffee: 'Food',
  grocery: 'Food', groceries: 'Food', restaurant: 'Food', snack: 'Food', meal: 'Food', drinks: 'Food', eating: 'Food',
  uber: 'Transport', taxi: 'Transport', fuel: 'Transport', gas: 'Transport', car: 'Transport', cab: 'Transport',
  transport: 'Transport', bus: 'Transport', train: 'Transport', flight: 'Transport', petrol: 'Transport',
  rent: 'Housing', mortgage: 'Housing', housing: 'Housing', house: 'Housing', apartment: 'Housing',
  netflix: 'Entertainment', movie: 'Entertainment', cinema: 'Entertainment', games: 'Entertainment',
  game: 'Entertainment', spotify: 'Entertainment', entertainment: 'Entertainment', fun: 'Entertainment',
  electricity: 'Bills', water: 'Bills', internet: 'Bills', phone: 'Bills', bill: 'Bills', bills: 'Bills', subscription: 'Bills',
  doctor: 'Health', pharmacy: 'Health', gym: 'Health', medicine: 'Health', meds: 'Health', hospital: 'Health', dentist: 'Health',
  clothes: 'Shopping', shopping: 'Shopping', amazon: 'Shopping', shoes: 'Shopping', clothing: 'Shopping',
  salary: 'Salary', wage: 'Salary', paycheck: 'Salary', pay: 'Salary',
  freelance: 'Freelance', invoice: 'Freelance', gig: 'Freelance', client: 'Freelance',
  dividend: 'Investments', investment: 'Investments', interest: 'Investments', stocks: 'Investments',
}

const INCOME_WORDS = [
  'earned', 'earn', 'salary', 'income', 'received', 'got paid', 'get paid',
  'freelance', 'invoice', 'dividend', 'refund', 'refunded', 'bonus', 'paycheck', 'wage', 'made',
]

const SAVINGS_WORDS = ['savings', 'saving', 'saved', 'save']

const DELETE_WORDS = ['delete', 'clear', 'remove', 'reset', 'wipe', 'erase']

function editDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const d: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) d[i][0] = i
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  }
  return d[m][n]
}

function isDeleteWord(w: string): boolean {
  if (DELETE_WORDS.includes(w)) return true
  return w.length >= 4 && DELETE_WORDS.some((x) => editDistance(w, x) <= 1)
}

function parseAmount(raw: string): number {
  let s = raw.replace(/,/g, '').toLowerCase()
  let mult = 1
  if (s.endsWith('k')) {
    mult = 1000
    s = s.slice(0, -1)
  }
  const n = parseFloat(s)
  return Number.isFinite(n) ? n * mult : NaN
}

function categoryIn(words: string[], cats: string[]): string | null {
  for (const w of words) {
    const c = cats.find((x) => x.toLowerCase() === w)
    if (c) return c
  }
  for (const w of words) {
    const v = CATEGORY_HINTS[w]
    if (v && cats.includes(v)) return v
  }
  return null
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function tidy(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t
}

function isQuestion(msg: string): boolean {
  const t = msg.trim()
  if (t.endsWith('?')) return true
  return /^(how|what|whats|why|when|where|which|who|should|can|could|would|will|is|are|do|does|did|am|tell|show|explain|give|help)\b/i.test(
    t,
  )
}

function domainFrom(text: string): string | null {
  const m = text.toLowerCase()
  if (/\b(health|symptom|blood pressure|bp|sugar|weight|sleep|meds?|medicine|doctor)\b/.test(m)) return 'health'
  if (/\b(ran|run|jog|walk|gym|workout|pushups?|squats?|lift|yoga|steps|km|miles?|reps?)\b/.test(m)) return 'fitness'
  if (/\b(mood|feel|feeling|stress|anxious|happy|focus|meditat)\b/.test(m)) return 'mind'
  return null
}

export function parseIntents(message: string, activeDomain = 'finance'): Intent[] {
  const msg = message.trim()
  const lower = msg.toLowerCase()

  if (isQuestion(msg)) return []

  const words = lower.split(/[^a-z]+/).filter(Boolean)
  if (words.some(isDeleteWord)) {
    if (/\b(all|everything)\b/.test(lower)) return [{ type: 'clear_data', scope: 'all' }]
    const expenseCat = categoryIn(words, EXPENSE_CATEGORIES)
    const incomeCat = categoryIn(words, INCOME_CATEGORIES)
    const cat = expenseCat ?? incomeCat

    if (/\bbudgets?\b/.test(lower))
      return [{ type: 'clear_data', scope: 'finance', what: 'budgets', ...(expenseCat ? { category: expenseCat } : {}) }]
    if (/\bincome\b/.test(lower))
      return [{ type: 'clear_data', scope: 'finance', what: 'income', ...(incomeCat ? { category: incomeCat } : {}) }]
    if (/\b(expenses?|spending)\b/.test(lower))
      return [{ type: 'clear_data', scope: 'finance', what: 'expenses', ...(expenseCat ? { category: expenseCat } : {}) }]
    for (const d of ['finance', 'health', 'fitness', 'mind', 'notes'])
      if (new RegExp(`\\b${d}\\b`).test(lower)) return [{ type: 'clear_data', scope: d }]
    if (incomeCat && !expenseCat)
      return [{ type: 'clear_data', scope: 'finance', what: 'income', category: incomeCat }]
    if (cat) return [{ type: 'clear_data', scope: 'finance', what: 'expenses', category: cat }]

    const stop = new Set([
      'my', 'the', 'this', 'that', 'it', 'them', 'all', 'data', 'records',
      'record', 'please', 'now', 'everything', 'entry', 'entries', 'here',
    ])
    const meaningful = words.filter((w) => !stop.has(w) && !isDeleteWord(w))
    if (meaningful.length === 0) return [{ type: 'clear_data', scope: activeDomain }]
    return [] // an unmapped word like "savings": defer to Sage
  }

  const dom = domainFrom(lower) ?? (activeDomain !== 'finance' ? activeDomain : null)
  const hasMoneyWord = /\b(spent|spend|paid|pay|bought|buy|cost|budget|salary|earned|income|expense)\b/.test(lower)
  if (dom && dom !== 'finance' && !hasMoneyWord) {
    const stripped = msg.replace(/^\s*(log|record|add|note|track)\s+(that\s+)?/i, '').trim()
    const text = tidy(stripped)
    if (text) {
      const numM = msg.match(/(\d[\d,]*\.?\d*)\s*(km|kg|miles?|reps?|steps|lbs?|min|minutes?|hours?)?/i)
      const amount = numM ? parseAmount(numM[1]) : NaN
      return [{ type: 'add_entry', domain: dom, text, ...(Number.isFinite(amount) ? { amount } : {}) }]
    }
  }

  const raw = lower.split(/\s+/)
  const tokens = raw.map((t) => t.replace(/^[($]+|[).,;]+$/g, ''))
  const boundaryAfter = raw.map((t) => /[,;]$/.test(t) || /^(and|plus|then|&)$/.test(t.replace(/[^a-z&]/g, '')))
  const amountRe = /^[$£€₦]?(\d[\d,]*\.?\d*k?)$/
  const amtIdx = tokens.map((t, i) => (amountRe.test(t) ? i : -1)).filter((i) => i >= 0)
  const clean = (w: string) => w.replace(/[^a-z]/g, '')
  const out: Intent[] = []

  amtIdx.forEach((i, p) => {
    const amount = parseAmount(tokens[i].match(amountRe)![1])
    if (!(amount > 0)) return

    let left = (amtIdx[p - 1] ?? -1) + 1
    for (let j = i - 1; j >= left; j--) if (boundaryAfter[j]) { left = j + 1; break }
    let right = (amtIdx[p + 1] ?? tokens.length) - 1
    for (let j = i; j <= right; j++) if (boundaryAfter[j]) { right = j; break }

    const owned = amtIdx[p + 1] !== undefined && right === amtIdx[p + 1] - 1 ? right - 1 : right

    let isBudget = false
    let isIncome = false
    let isSavings = false
    for (let j = left; j <= owned; j++) {
      const w = clean(tokens[j])
      if (!w) continue
      if (/^budgets?$/.test(w)) isBudget = true
      if (SAVINGS_WORDS.includes(w)) isSavings = true
      if (INCOME_WORDS.includes(w) || INCOME_CATEGORIES.map((c) => c.toLowerCase()).includes(w)) isIncome = true
    }

    const lookCats = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
    let cat: string | null = null
    let descriptor: string | null = null
    const tryWord = (w: string) => {
      const c = categoryIn([w], lookCats)
      if (c && !cat) {
        cat = c
        descriptor = w
      }
    }
    for (let j = i - 1; j >= left && !cat; j--) tryWord(clean(tokens[j]))
    for (let j = i + 1; j <= owned && !cat; j++) tryWord(clean(tokens[j]))

    const note = cap(descriptor ?? (cat ?? (isIncome ? 'Salary' : 'Other')).toLowerCase())

    if (isBudget) out.push({ type: 'set_budget', category: cat ?? 'Other', limit: amount })
    else if (isSavings && !isIncome && !cat) out.push({ type: 'add_entry', domain: 'finance', text: `Saved ${amount}`, amount })
    else if (isIncome) out.push({ type: 'add_transaction', txType: 'income', amount, category: cat ?? 'Salary', note })
    else out.push({ type: 'add_transaction', txType: 'expense', amount, category: cat ?? 'Other', note })
  })

  return out
}

export { cap }
