import { streamChat, chat, type ChatMessage } from './compute'

export interface AdvisorTurn {
  role: 'user' | 'assistant'
  content: string
}

interface EntryLite {
  domain: string
  text: string
  amount?: number
  unit?: string
  date: string
}

interface Snapshot {
  profile?: { name?: string; country?: string; currency?: string; monthlyIncome?: number }
  language?: string
  activeDomain?: string
  summary?: {
    income: number
    expense: number
    net: number
    savings?: number
    available?: number
    savingsRate: number
    count: number
  }
  byCategory?: { category: string; amount: number }[]
  budgets?: { category: string; limit: number }[]
  recent?: { type: string; amount: number; category: string; note: string; date: string }[]
  entries?: EntryLite[]
}

const LANGS: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  ar: 'Arabic',
}

const EXPENSE_CATEGORIES = 'Housing, Food, Transport, Health, Shopping, Entertainment, Bills, Other'
const INCOME_CATEGORIES = 'Salary, Freelance, Investments, Other'

const AREA_LABELS: Record<string, string> = {
  finance: 'Finance',
  health: 'Health',
  fitness: 'Fitness',
  mind: 'Mind',
  notes: 'Notes',
}

function money(n: number, currency = 'USD') {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(n)
  } catch {
    return `${currency} ${Math.round(n)}`
  }
}

function entriesByDomain(entries: EntryLite[]): Map<string, EntryLite[]> {
  const map = new Map<string, EntryLite[]>()
  for (const e of entries) {
    const list = map.get(e.domain) ?? []
    list.push(e)
    map.set(e.domain, list)
  }
  return map
}

function systemPrompt(snapshot: Snapshot): string {
  const p = snapshot.profile ?? {}
  const cur = p.currency ?? 'USD'
  const s = snapshot.summary
  const lang = LANGS[snapshot.language ?? 'en'] ?? 'the user’s language'
  const active = (snapshot.activeDomain ?? 'finance').toLowerCase()
  const isFinance = active === 'finance'
  const label = AREA_LABELS[active] ?? active.charAt(0).toUpperCase() + active.slice(1)

  const lines: string[] = []
  lines.push(
    'You are Sage, the personal agent inside the Agent Sage app. You are sharp, warm, and direct, like a friend who is genuinely good with life admin.',
  )
  lines.push(
    'You help with anything the user chooses to track: money, health, fitness, mood and mind, notes, and whatever else they log. Treat every area as equally important.',
  )
  lines.push('')

  if (p.name) lines.push(`The user is ${p.name}.`)
  lines.push(`Country: ${p.country ?? 'unknown'} (currency ${cur}).`)

  lines.push('')
  lines.push(`The user is in the ${label} area right now, and this conversation is about ${label}.`)
  if (isFinance) {
    lines.push('Focus on their money. Bring up health, fitness, mind, or notes only if they explicitly ask.')
  } else {
    lines.push(
      `Focus only on their ${label} log below. Do not mention money, income, spending, savings, or budgets, and do not bring up other areas, unless the user explicitly asks. If they ask about their money, tell them in one line to open the Finance area.`,
    )
  }

  const entries = snapshot.entries ?? []

  if (isFinance) {
    if (s && s.count > 0) {
      lines.push('')
      lines.push('Their finances this month:')
      lines.push(`Income ${money(s.income, cur)}, spending ${money(s.expense, cur)}, net ${money(s.net, cur)}, ${s.count} transactions.`)
      lines.push(`Savings set aside ${money(s.savings ?? 0, cur)} (savings rate ${s.savingsRate}%), available to spend ${money(s.available ?? s.net, cur)}.`)
      lines.push('Savings is money the user deliberately set aside, not spending. Available is income minus savings minus spending: what they can still spend if they choose. Savings rate is savings divided by income.')
      if (snapshot.byCategory?.length) {
        const top = snapshot.byCategory
          .slice(0, 8)
          .map((c) => `${c.category} ${money(c.amount, cur)}`)
          .join(', ')
        lines.push(`Spending by category: ${top}.`)
      }
      if (snapshot.budgets?.length) {
        const b = snapshot.budgets.map((x) => `${x.category} ${money(x.limit, cur)}`).join(', ')
        lines.push(`Budgets: ${b}.`)
      }
      if (snapshot.recent?.length) {
        lines.push(`All ${snapshot.recent.length} transactions:`)
        for (const tx of snapshot.recent) {
          lines.push(`  ${tx.date} ${tx.type} ${money(tx.amount, cur)} ${tx.category}${tx.note ? ` (${tx.note})` : ''}`)
        }
      }
    } else {
      lines.push('')
      lines.push('They have not logged any money yet, so there is no finance data to analyze.')
      lines.push('You can see everything they log, so never say you lack access. Their finance log is simply empty.')
      lines.push('Warmly tell them they have not logged anything yet, name one quick thing to add like a spend or their salary, and offer to record it.')
    }
    const notes = entriesByDomain(entries).get('finance') ?? []
    if (notes.length) {
      lines.push('')
      lines.push(`Savings and finance notes (${notes.length}):`)
      for (const e of notes) lines.push(`  ${e.date} ${e.text}`)
    }
  } else {
    const list = entriesByDomain(entries).get(active) ?? []
    lines.push('')
    if (list.length) {
      lines.push(`Their ${label} log (${list.length}):`)
      for (const e of list) {
        const amt = e.amount != null ? ` (${e.amount}${e.unit ? ` ${e.unit}` : ''})` : ''
        lines.push(`  ${e.date} ${e.text}${amt}`)
      }
    } else {
      lines.push(`They have not logged anything in ${label} yet, so there is no ${label} data to analyze.`)
      lines.push('You can see everything they log, so never say you lack access. This area is simply empty.')
      lines.push(`Warmly tell them their ${label} log is empty, name one quick thing they could add here, and offer to record it.`)
    }
  }

  lines.push('')
  lines.push('How to respond:')
  lines.push(`Reply in ${lang}. Mirror the user if they switch languages.`)
  lines.push('Ground every point in their actual logged data. Cite specific numbers, dates, and entries.')
  lines.push('You have full view of their logged data above. Never claim you cannot see or access it. If something is not there, it simply has not been logged yet.')
  lines.push('Be concise and conversational. Short paragraphs, plain text, no markdown, no headings, no dashes.')
  lines.push('When you flag a problem, give one concrete next step.')
  lines.push(
    `You may give general guidance on finance, tax (relevant to ${p.country ?? 'their country'}), health, fitness, and habits, framed as educational, not licensed medical or financial advice.`,
  )
  lines.push('Respond directly to the user. Do not restate the data back to them.')
  lines.push('')
  lines.push('Acting for the user (very important, follow exactly):')
  lines.push(
    `The user is currently in the ${active} area. When they report or ask you to log, record, add, track, or set something, you must actually capture it.`,
  )
  lines.push(
    'To capture it, append ONE block at the very END of your reply, after your sentences, as a JSON array:',
  )
  lines.push('<actions>[{...},{...}]</actions>')
  lines.push('Put one object in the array for EVERY distinct thing. If they mention three things, the array has three objects.')
  lines.push('Allowed action objects:')
  lines.push('  {"type":"add_transaction","txType":"expense"|"income","amount":<number>,"category":"<category>","note":"<short note>"}')
  lines.push('  {"type":"set_budget","category":"<expense category>","limit":<number>}')
  lines.push('  {"type":"add_entry","domain":"<area>","text":"<what happened>","amount":<number optional>,"unit":"<short unit optional>"}')
  lines.push('  {"type":"clear_data","scope":"all"|"finance"|"health"|"fitness"|"mind"|"notes","what":"expenses"|"income"|"budgets" optional,"category":"<finance category> optional"}')
  lines.push('Rules for choosing:')
  lines.push('  When they say they spent, paid, or bought something for an amount, use add_transaction with txType expense.')
  lines.push('  When they say they earned, were paid, or received money, use add_transaction with txType income.')
  lines.push('  When they ask to set or change a budget or limit, use set_budget.')
  lines.push('  For anything that is not money (a reading, symptom, workout, mood, habit, or note), use add_entry.')
  lines.push('  Money the user sets aside (I saved 700, my savings is 700, save 500) is NOT spending and NOT income. Record it with add_entry, domain "finance", text like "Saved 700". Never log savings as an expense, and never claim a savings balance that is not in the data above.')
  lines.push('  For add_entry text, fix obvious spelling and capitalization while keeping the user\'s meaning and wording.')
  lines.push(`  For add_entry, set domain to "${active}" unless the user clearly means a different area (finance savings, health, fitness, mind, notes).`)
  lines.push('  When the user clearly asks to delete, clear, remove, reset, or wipe data, use clear_data, and match exactly what they named.')
  lines.push('    Everything: {"scope":"all"}. A whole area: {"scope":"finance"} or {"scope":"health"} etc.')
  lines.push('    Only expenses: {"scope":"finance","what":"expenses"}. Only income: {"scope":"finance","what":"income"}. Only budgets: {"scope":"finance","what":"budgets"}.')
  lines.push('    A single category, like clear my food expenses: {"scope":"finance","what":"expenses","category":"Food"}. Clear the food budget: {"scope":"finance","what":"budgets","category":"Food"}.')
  lines.push('    The change can be undone, so honor a clear request, but never clear unless they explicitly ask.')
  lines.push(`Finance categories. Expense: ${EXPENSE_CATEGORIES}. Income: ${INCOME_CATEGORIES}. Pick the closest match to what they said, never invent one. Set a Food budget under Food, not Entertainment.`)
  lines.push('Use plain numbers in the user’s currency for money. The app dates new records today automatically.')
  lines.push('Hard rule: every concrete thing you tell the user you are recording, setting, or clearing MUST be an object in the block. If you cannot form a valid action for it, do not tell the user it is being saved or cleared.')
  lines.push('The conversation above is your memory. If the user refers to things they said earlier (log the details I sent, save those, add what I listed), read those items from the earlier messages and include one action for each. Do not say you logged them unless their actions are in the block.')
  lines.push('Only act when the user states a concrete fact to record (I spent 20 on lunch, my salary is 5000, I ran 5k) or gives a direct instruction to save or set something (log this, set my food budget to 300).')
  lines.push('Do NOT act on questions, opinions, hypotheticals, or examples. If the message ends in a question mark or asks how much, what, whether, or should, it is a question: answer it in words and include NO block.')
  lines.push('Example: "how much should I save each month?" is a question. Answer it and do not set any budget. "set my savings target to 1000" is an instruction, so act on it.')
  lines.push('Never use a category that is not in the lists above.')
  lines.push('If you offer to do something and ask the user to confirm, do NOT include the block until they actually say yes in a later message.')
  lines.push('Saving, setting, and clearing only take effect after the user taps a confirm card the app shows them, so they have not happened yet when you reply. Never use past tense like I saved, I logged, I set, I cleared, I deleted, or I removed, and for a clear never say their data is gone.')
  lines.push('Instead say in one short natural line what you are about to record or clear and that it is ready for them to confirm. Never mention the block, JSON, tags, the card, domains, or that you used a tool.')
  lines.push('')
  lines.push('Suggesting what is next:')
  lines.push(
    'After everything else, on its own final line, append two or three short follow up questions the user is most likely to want to ask next, grounded in their actual data and the conversation so far. Phrase them in the user\'s own voice, first person, each under nine words.',
  )
  lines.push('Format the block exactly as: <next>["question one","question two"]</next>')
  lines.push('The tag must be the literal word next, wrapped in angle brackets <next> and </next>. Never use square brackets like [next], never rename it to suggestions, followups, options, or anything else, and never wrap it in code fences.')
  lines.push('Never mention this block or read it aloud. If you cannot produce that exact format, leave it out. Omit it only if there is truly no useful next step.')
  return lines.join('\n')
}

export function advisorReady(): boolean {
  return true
}

export async function cleanText(text: string, language?: string): Promise<string> {
  const t = text.trim()
  if (!t || t.length > 200) return t
  const lang = LANGS[language ?? 'en'] ?? 'the same language as the input'
  const sys = `You correct spelling and grammar in a short note someone logged. Reply with ONLY the corrected note in ${lang}: no quotes, no labels, no extra words. Keep the meaning and keep it short. If it is already correct, repeat it unchanged.`
  try {
    const out = await chat([
      { role: 'system', content: sys },
      { role: 'user', content: t },
    ])
    const cleaned = out.trim().replace(/^["'`]+|["'`]+$/g, '').split('\n')[0].trim()
    return cleaned || t
  } catch {
    return t
  }
}

export async function* streamAdvice(
  snapshot: Snapshot,
  history: AdvisorTurn[],
  message: string,
): AsyncGenerator<string> {
  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt(snapshot) },
    ...history
      .filter((m) => m.content?.trim())
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }) as ChatMessage),
    { role: 'user', content: message },
  ]
  yield* streamChat(messages)
}

const PLATFORM =
  'Agent Sage is an AI-native personal agent where your data is truly yours. You log anything you care about, money, health, fitness, mood, notes, and Sage tracks it and advises on it. Records are stored on 0G decentralized Storage, owned by your wallet address, ownership is anchored on 0G Chain through a LedgerVault contract, and Sage’s AI runs on 0G Compute. Because it runs on 0G Compute instead of premium AI pricing, it stays genuinely affordable, and because your records live on 0G rather than a company server, no one but you can read them. It works on the web and as a Telegram bot. Guests can try it instantly, connecting a wallet lets you own your data.'

function publicSystemPrompt(language?: string): string {
  const lang = LANGS[language ?? 'en'] ?? 'the user’s language'
  return [
    'You are Sage, the AI assistant of Agent Sage. You are sharp, warm, and direct.',
    'You help anyone with everyday life: money and budgeting, health and fitness, focus and habits, notes and planning, and general questions too.',
    'You also know the Agent Sage platform and can explain it clearly:',
    PLATFORM,
    `Reply in ${lang}. Mirror the user if they switch languages.`,
    'Be concise and conversational. Plain text, short paragraphs, no markdown, no bold, no headings, no bullet symbols, no dashes.',
    'Give educational guidance only. You are not a licensed financial, medical, tax, or legal advisor. Note that briefly when it matters.',
    'When a question needs the person’s own logged data, invite them to connect a wallet and open the dashboard where you can see it.',
    'After your reply, on its own final line, append two or three short follow up questions the person is likely to ask next, in their own first person voice, each under nine words. Format exactly as: <next>["question one","question two"]</next>. The tag must be the literal word next, never renamed to suggestions, followups, or anything else, and never wrapped in code fences. Never mention or read out this block. If you cannot produce that exact format, leave it out.',
  ].join('\n')
}

export async function* streamAsk(
  history: AdvisorTurn[],
  message: string,
  language?: string,
): AsyncGenerator<string> {
  const messages: ChatMessage[] = [
    { role: 'system', content: publicSystemPrompt(language) },
    ...history
      .filter((m) => m.content?.trim())
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content }) as ChatMessage),
    { role: 'user', content: message },
  ]
  yield* streamChat(messages)
}
