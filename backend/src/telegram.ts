import { Bot, InlineKeyboard } from 'grammy'
import type { Message } from 'grammy/types'
import { ethers } from 'ethers'
import crypto from 'crypto'
import { TELEGRAM_BOT_TOKEN, APP_URL, UNLOCK_MESSAGE, NETWORK } from './config'
import { streamAdvice, streamAsk, cleanText, type AdvisorTurn } from './services/brain'
import { loadUserState, loadUserStateByHash, saveUserState } from './services/userstore'
import { recordHistory } from './services/chain'
import {
  initSessionStore,
  getSession,
  setSession,
  deleteSession,
  type Session,
} from './services/sessionstore'
import {
  summarize,
  byCategory,
  money,
  parseActions,
  cleanReply,
  applyActions,
  describeActions,
  summarizeEntries,
  type SageAction,
} from './finance'
import { parseIntents } from './intents'
import type { SageState } from './types'

const FOREVER = Number.MAX_SAFE_INTEGER
const KEY_VISIBLE_MS = 2 * 60 * 1000 // auto-delete a shown private key after this

const DOMAINS = ['finance', 'health', 'fitness', 'mind', 'notes']
const DOMAIN_LABELS: Record<string, string> = {
  finance: 'Finance',
  health: 'Health',
  fitness: 'Fitness',
  mind: 'Mind',
  notes: 'Notes',
}

interface Pending {
  actions: SageAction[]
  labels: string[]
  isDelete: boolean
}

const linkTokens = new Map<string, { chatId: number; exp: number }>()
const mode = new Map<number, 'assistant' | 'dashboard'>()
const activeDomains = new Map<number, string>()
const working = new Map<number, SageState>()
const dirty = new Map<number, boolean>()
const pendings = new Map<number, Pending>()
const chatHistory = new Map<number, AdvisorTurn[]>()
const askHistory = new Map<number, AdvisorTurn[]>()
const awaitingKey = new Set<number>()
const suggestionStore = new Map<number, string[]>()
const versionStore = new Map<number, { rootHash: string; index: number; time?: number }[]>()

function savedWhen(v: { index: number; time?: number }): string {
  if (!v.time) return `Version ${v.index + 1}`
  return new Date(v.time).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

let bot: Bot | null = null

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
const domainOf = (chatId: number) => activeDomains.get(chatId) ?? 'finance'

function emptyState(): SageState {
  return {
    profile: { name: '', country: 'United States', currency: 'USD', monthlyIncome: 0 },
    transactions: [],
    budgets: [],
    entries: [],
  }
}

function active(chatId: number): Session | null {
  return getSession(chatId) ?? null
}

async function unlock(chatId: number): Promise<{ address: string; signature: string } | null> {
  const s = active(chatId)
  if (!s) return null
  if (s.privateKey) {
    const w = new ethers.Wallet(s.privateKey)
    return { address: w.address, signature: await w.signMessage(UNLOCK_MESSAGE) }
  }
  if (s.signature) return { address: s.address, signature: s.signature }
  return null
}

async function collect(gen: AsyncGenerator<string>): Promise<string> {
  let full = ''
  for await (const chunk of gen) full += chunk
  return full
}

function stripMarkdown(s: string): string {
  return s
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/\*\*/g, '')
    .replace(/(^|\s)\*(?!\s)/g, '$1')
    .replace(/`+/g, '')
    .replace(/^\s*[-*+]\s+/gm, '• ')
    .trim()
}

function extractReply(full: string): { text: string; suggestions: string[] } {
  let suggestions: string[] = []
  const tag =
    full.match(/<(?:next|suggestions)>([\s\S]*?)<\/(?:next|suggestions)>/i) ||
    full.match(/\[next\]\s*(\[[\s\S]*?\])/i)
  if (tag) {
    const raw = tag[1].trim().replace(/^\[next\]/i, '').trim()
    try {
      const arr = JSON.parse(raw.startsWith('[') ? raw : `[${raw}]`)
      if (Array.isArray(arr)) suggestions = arr.map((x) => String(x).trim()).filter(Boolean).slice(0, 3)
    } catch {}
  }
  let text = full
    .replace(/<(?:next|suggestions)>[\s\S]*?<\/(?:next|suggestions)>/gi, '')
    .replace(/\[next\]\s*\[[\s\S]*?\]/gi, '')
  text = stripMarkdown(cleanReply(text)).trim()
  return { text, suggestions }
}

function mainMenu() {
  return new InlineKeyboard()
    .text('Dashboard', 'go:dashboard')
    .row()
    .text('Talk to Sage', 'go:assistant')
    .row()
    .text('Wallet', 'go:wallet')
    .text('Settings', 'go:settings')
}

function areasKeyboard(chatId: number) {
  const cur = domainOf(chatId)
  const kb = new InlineKeyboard()
  DOMAINS.forEach((d, i) => {
    kb.text(`${d === cur ? '• ' : ''}${DOMAIN_LABELS[d]}`, `area:${d}`)
    if (i % 2 === 1) kb.row()
  })
  return kb
}

function dashboardKeyboard() {
  return new InlineKeyboard()
    .text('Summary', 'dash:summary')
    .text('Switch area', 'dash:areas')
    .row()
    .text('Save to 0G', 'dash:commit')
    .text('Restore', 'dash:load')
    .row()
    .text('Versions', 'dash:versions')
}

function confirmKeyboard(isDelete: boolean) {
  return new InlineKeyboard()
    .text(isDelete ? 'Delete' : 'Add', 'confirm:yes')
    .text('Dismiss', 'confirm:no')
}

function walletKeyboard(chatId: number) {
  const s = active(chatId)
  const kb = new InlineKeyboard()
  if (s) {
    kb.text('Show address', 'wallet:show')
  } else {
    kb.text('Create wallet', 'wallet:create').row()
    kb.text('Import wallet', 'wallet:import').row()
    kb.text('Connect from web', 'wallet:connect')
  }
  return kb
}

function settingsKeyboard() {
  return new InlineKeyboard()
    .text('Export private key', 'set:export')
    .row()
    .text('Delete wallet', 'set:delete')
}

async function ensureWorking(chatId: number): Promise<{ state: SageState; address: string; signature: string } | null> {
  const u = await unlock(chatId)
  if (!u) return null
  if (!working.has(chatId)) {
    const loaded = await loadUserState(u.address, u.signature)
    working.set(chatId, loaded ?? emptyState())
    dirty.set(chatId, false)
  }
  return { state: working.get(chatId)!, address: u.address, signature: u.signature }
}

const NO_WALLET = 'You need a wallet first. Open Wallet to create, import, or connect one.'
const DASH_HINT = '\n\nSage is right here. Just type a message to ask about this area or to log something, like "spent 20 on lunch".'

function summaryText(state: SageState): string {
  const cur = state.profile.currency
  const s = summarize(state.transactions, undefined, state.entries)
  const cats = byCategory(state.transactions)
    .slice(0, 5)
    .map((c) => `  ${c.category}: ${money(c.amount, cur)}`)
    .join('\n')
  const lines = [
    'This month',
    `Income: ${money(s.income, cur)}`,
    `Spending: ${money(s.expense, cur)}`,
    `Net: ${money(s.net, cur)}`,
    `Savings: ${money(s.savings, cur)} (rate ${s.savingsRate}%)`,
    `Available to spend: ${money(s.available, cur)}`,
    `Transactions: ${s.count}`,
  ]
  if (cats) lines.push('', 'Top spending:', cats)
  const byDomain = summarizeEntries(state.entries)
  const other: string[] = []
  for (const [d, c] of byDomain) other.push(`  ${DOMAIN_LABELS[d] ?? d}: ${c.thisMonth} this month, ${c.total} total`)
  if (other.length) lines.push('', 'Other areas:', ...other)
  return lines.join('\n')
}

export function createLinkToken(chatId: number): string {
  const token = crypto.randomBytes(16).toString('hex')
  linkTokens.set(token, { chatId, exp: Date.now() + 10 * 60 * 1000 })
  return token
}

export async function consumeLink(token: string, address: string, signature: string): Promise<boolean> {
  const p = linkTokens.get(token)
  if (!p || p.exp <= Date.now()) return false
  let recovered: string
  try {
    recovered = ethers.verifyMessage(UNLOCK_MESSAGE, signature)
  } catch {
    return false
  }
  if (recovered.toLowerCase() !== address.toLowerCase()) return false
  linkTokens.delete(token)
  await setSession(p.chatId, { address: recovered, signature, exp: FOREVER })
  working.delete(p.chatId)
  try {
    await bot?.api.sendMessage(p.chatId, `Wallet linked: ${short(recovered)}\nOpen Log and track to start.`)
  } catch {}
  return true
}

function connectLink(chatId: number): string {
  const token = createLinkToken(chatId)
  return `Open this link, connect your wallet, and sign once (valid 10 minutes):\n${APP_URL}/?tg=${token}`
}

const webLinkTokens = new Map<string, { address: string; signature: string; exp: number }>()

export function createWebLinkToken(address: string, signature: string): string {
  const token = crypto.randomBytes(16).toString('hex')
  webLinkTokens.set(token, { address, signature, exp: Date.now() + 10 * 60 * 1000 })
  return token
}

async function consumeStartToken(token: string, chatId: number): Promise<string | null> {
  const p = webLinkTokens.get(token)
  if (!p || p.exp <= Date.now()) return null
  webLinkTokens.delete(token)
  await setSession(chatId, { address: p.address, signature: p.signature, exp: FOREVER })
  working.delete(chatId)
  return p.address
}

async function sendDisappearing(chatId: number, text: string) {
  const m = (await bot?.api.sendMessage(chatId, text)) as Message | undefined
  if (m) {
    setTimeout(() => {
      bot?.api.deleteMessage(chatId, m.message_id).catch(() => {})
    }, KEY_VISIBLE_MS)
  }
}

const WELCOME =
  'Welcome to Agent Sage, your personal agent for money, health, fitness, mood, and notes. Everything you log is yours, the same data you see on the web.\n\nWhat would you like to do?'

export async function startBot() {
  if (!TELEGRAM_BOT_TOKEN) {
    console.log('telegram bot disabled (set TELEGRAM_BOT_TOKEN to enable)')
    return
  }
  await initSessionStore()
  bot = new Bot(TELEGRAM_BOT_TOKEN)

  bot.api
    .setMyCommands([
      { command: 'menu', description: 'Open the main menu' },
      { command: 'dashboard', description: 'Log and track your money, health, fitness, and more' },
      { command: 'assistant', description: 'Talk to Sage about anything' },
      { command: 'wallet', description: 'Create, import, or connect a wallet' },
      { command: 'settings', description: 'Export or delete your key' },
    ])
    .catch((e) => console.error('setMyCommands failed', e))

  const openMenu = (ctx: any) => {
    mode.delete(ctx.chat.id)
    return ctx.reply(WELCOME, { reply_markup: mainMenu() })
  }
  bot.command('start', async (ctx) => {
    const token = (typeof ctx.match === 'string' ? ctx.match : '').trim()
    if (token) {
      const address = await consumeStartToken(token, ctx.chat.id)
      if (address) {
        mode.delete(ctx.chat.id)
        return ctx.reply(
          `Wallet linked: ${short(address)}\nYou can log and ask Sage here now, with the same data as the web.`,
          { reply_markup: mainMenu() },
        )
      }
    }
    return openMenu(ctx)
  })
  bot.command('menu', openMenu)

  bot.command('assistant', (ctx) => enterAssistant(ctx.chat.id, ctx))
  bot.command('dashboard', (ctx) => enterDashboard(ctx.chat.id, ctx))
  bot.command('wallet', (ctx) => ctx.reply(walletText(ctx.chat.id), { reply_markup: walletKeyboard(ctx.chat.id) }))
  bot.command('settings', (ctx) => ctx.reply('Settings', { reply_markup: settingsKeyboard() }))

  bot.on('callback_query:data', async (ctx) => {
    const chatId = ctx.chat?.id ?? ctx.from.id
    const data = ctx.callbackQuery.data
    try {
      await ctx.answerCallbackQuery()
      await handleCallback(chatId, data, ctx)
    } catch (e) {
      console.error('telegram callback error:', e)
      try {
        await ctx.reply('Something went wrong. Please try again.')
      } catch {}
    }
  })

  bot.on('message:text', async (ctx) => {
    const chatId = ctx.chat.id
    const text = ctx.message.text
    if (text.startsWith('/')) return

    if (awaitingKey.has(chatId)) {
      awaitingKey.delete(chatId)
      try {
        await ctx.deleteMessage()
      } catch {}
      try {
        const w = new ethers.Wallet(text.trim())
        await setSession(chatId, { address: w.address, privateKey: w.privateKey, exp: FOREVER })
        working.delete(chatId)
        return ctx.reply(`Imported wallet ${short(w.address)}. I deleted your message with the key for safety.`, {
          reply_markup: mainMenu(),
        })
      } catch {
        return ctx.reply('That does not look like a valid private key. Open Wallet to try again.')
      }
    }

    await ctx.replyWithChatAction('typing')
    try {
      if (mode.get(chatId) === 'assistant') return await handleAssistant(chatId, text, ctx)
      return await handleDashboard(chatId, text, ctx)
    } catch (e) {
      console.error('telegram message error:', e)
      return ctx.reply('Something went wrong. Please try again.')
    }
  })

  bot.catch((err) => console.error('telegram bot error', err.error))
  bot.start().catch((e) => console.error('telegram bot failed to start', e))
  console.log('telegram bot started')
}

function walletText(chatId: number): string {
  const s = active(chatId)
  return s
    ? `Active wallet: ${short(s.address)}\n\nThis is your key to your data. The same wallet shows the same data on the web.`
    : 'No wallet yet. Create a new one, import a private key, or connect from the web. Any EVM wallet works.'
}

async function enterAssistant(chatId: number, ctx: any) {
  mode.set(chatId, 'assistant')
  askHistory.delete(chatId)
  return ctx.reply(
    'I am Sage. Ask me anything, about money, health, fitness, habits, or how Agent Sage works. This chat does not touch your saved data.\n\nUse /dashboard to log and track.',
  )
}

async function sendSage(ctx: any, chatId: number, full: string, fallback: string) {
  const { text, suggestions } = extractReply(full)
  const reply = text || fallback
  let kb: InlineKeyboard | undefined
  if (suggestions.length) {
    suggestionStore.set(chatId, suggestions)
    kb = new InlineKeyboard()
    suggestions.forEach((s, i) => kb!.text(s.length > 40 ? s.slice(0, 38) + '…' : s, `sug:${i}`).row())
  } else {
    suggestionStore.delete(chatId)
  }
  await ctx.reply(reply, kb ? { reply_markup: kb } : undefined)
  return reply
}

async function handleAssistant(chatId: number, text: string, ctx: any) {
  const history = askHistory.get(chatId) ?? []
  const full = await collect(streamAsk(history, text, 'en'))
  const reply = await sendSage(ctx, chatId, full, 'Sorry, I could not answer that just now.')
  askHistory.set(
    chatId,
    [...history, { role: 'user' as const, content: text }, { role: 'assistant' as const, content: reply }].slice(-12),
  )
}

async function enterDashboard(chatId: number, ctx: any) {
  if (!active(chatId)) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
  mode.set(chatId, 'dashboard')
  const w = await ensureWorking(chatId)
  if (!w) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
  return ctx.reply(
    `Pick an area to log and track. Sage works the same in each one.${DASH_HINT}`,
    { reply_markup: areasKeyboard(chatId) },
  )
}

async function handleDashboard(chatId: number, text: string, ctx: any) {
  if (!active(chatId)) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
  const w = await ensureWorking(chatId)
  if (!w) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
  const domain = domainOf(chatId)

  const local = parseIntents(text, domain)
  let desc = describeActions(w.state, local, domain)

  let reply = ''
  let suggestions: string[] = []
  if (!desc.actions.length) {
    const snapshot = buildSnapshot(w.state, domain)
    const history = chatHistory.get(chatId) ?? []
    const fullAi = await collect(streamAdvice(snapshot, history, text))
    const ex = extractReply(fullAi)
    reply = ex.text
    suggestions = ex.suggestions
    chatHistory.set(
      chatId,
      [...history, { role: 'user' as const, content: text }, { role: 'assistant' as const, content: reply }].slice(-12),
    )
    const aiDesc = describeActions(w.state, parseActions(fullAi), domain)
    if (aiDesc.actions.length) desc = aiDesc
  }

  if (desc.actions.length) {
    for (const a of desc.actions) {
      if (a.type === 'add_entry' && a.text) a.text = await cleanText(a.text)
    }
    desc = describeActions(w.state, desc.actions, domain)
    pendings.set(chatId, desc)
    const head = desc.isDelete ? 'I can delete:' : 'I can add:'
    const body = desc.labels.map((l) => `  • ${l}`).join('\n')
    const tail = reply ? `${reply}\n\n` : ''
    return ctx.reply(`${tail}${head}\n${body}`, { reply_markup: confirmKeyboard(desc.isDelete) })
  }

  const kb = new InlineKeyboard()
  if (suggestions.length) {
    suggestionStore.set(chatId, suggestions)
    suggestions.forEach((s, i) => kb.text(s.length > 40 ? s.slice(0, 38) + '…' : s, `sug:${i}`).row())
  } else {
    suggestionStore.delete(chatId)
  }
  kb.text('Summary', 'dash:summary').text('Switch area', 'dash:areas')
  return ctx.reply(reply || 'Tell me what to log, like "spent 20 on lunch" or "ran 5k".', { reply_markup: kb })
}

function buildSnapshot(state: SageState, domain: string) {
  return {
    profile: state.profile,
    activeDomain: domain,
    summary: summarize(state.transactions, undefined, state.entries),
    byCategory: byCategory(state.transactions),
    budgets: state.budgets,
    recent: state.transactions.slice(0, 120),
    entries: state.entries.slice(0, 200).map((e) => ({
      domain: e.domain,
      text: e.text,
      amount: e.amount,
      unit: e.unit,
      date: e.date,
    })),
  }
}

async function handleCallback(chatId: number, data: string, ctx: any) {
  if (data.startsWith('sug:')) {
    const list = suggestionStore.get(chatId) ?? []
    const q = list[Number(data.slice(4))]
    if (!q) return
    await ctx.reply(q)
    await ctx.replyWithChatAction('typing')
    if (mode.get(chatId) === 'assistant') return handleAssistant(chatId, q, ctx)
    return handleDashboard(chatId, q, ctx)
  }

  if (data === 'go:assistant') return enterAssistant(chatId, ctx)
  if (data === 'go:dashboard') return enterDashboard(chatId, ctx)
  if (data === 'go:wallet') return ctx.reply(walletText(chatId), { reply_markup: walletKeyboard(chatId) })
  if (data === 'go:settings') return ctx.reply('Settings', { reply_markup: settingsKeyboard() })

  if (data === 'wallet:create') {
    const w = ethers.Wallet.createRandom()
    await setSession(chatId, { address: w.address, privateKey: w.privateKey, exp: FOREVER })
    working.delete(chatId)
    await ctx.reply(`New wallet created: ${short(w.address)}`, { reply_markup: mainMenu() })
    await sendDisappearing(
      chatId,
      `Save these now, they will not be shown again and this message self-deletes in 2 minutes:\n\nPrivate key:\n${w.privateKey}\n\nRecovery phrase:\n${w.mnemonic?.phrase ?? ''}\n\nImport the same key into any EVM wallet to see your data on the web.`,
    )
    return
  }
  if (data === 'wallet:import') {
    awaitingKey.add(chatId)
    return ctx.reply('Send me your private key. I will delete your message right after for safety.')
  }
  if (data === 'wallet:connect') return ctx.reply(connectLink(chatId))
  if (data === 'wallet:show') {
    const s = active(chatId)
    if (!s) return ctx.reply(NO_WALLET)
    return ctx.reply(
      `Your wallet address\n<code>${s.address}</code>\n\nTap to copy. The same wallet shows the same data on the web.`,
      { parse_mode: 'HTML' },
    )
  }

  if (data === 'set:export') {
    const s = active(chatId)
    if (!s?.privateKey) return ctx.reply('No exportable key here. This wallet was connected from the web, so your key stays in your web wallet.')
    await ctx.reply('Here is your private key. It self-deletes in 2 minutes. Keep it secret.')
    await sendDisappearing(chatId, s.privateKey)
    return
  }
  if (data === 'set:delete') {
    return ctx.reply('Delete this wallet from the bot? Your data on 0G stays safe and you can re-import anytime.', {
      reply_markup: new InlineKeyboard().text('Yes, delete', 'set:delete:yes').text('Cancel', 'set:delete:no'),
    })
  }
  if (data === 'set:delete:yes') {
    await deleteSession(chatId)
    working.delete(chatId)
    chatHistory.delete(chatId)
    return ctx.reply('Wallet removed from this chat.', { reply_markup: mainMenu() })
  }
  if (data === 'set:delete:no') return ctx.reply('Cancelled. Your wallet is still here.')

  if (data.startsWith('area:')) {
    const d = data.slice(5)
    if (!DOMAINS.includes(d)) return
    activeDomains.set(chatId, d)
    mode.set(chatId, 'dashboard')
    const w = await ensureWorking(chatId)
    if (!w) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
    return ctx.reply(`${DOMAIN_LABELS[d]} selected.${DASH_HINT}`, { reply_markup: dashboardKeyboard() })
  }

  if (data === 'dash:areas') return ctx.reply('Pick an area.', { reply_markup: areasKeyboard(chatId) })
  if (data === 'dash:summary') {
    const w = await ensureWorking(chatId)
    if (!w) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
    const note = dirty.get(chatId) ? '\n\nYou have unsaved changes. Tap Save to 0G.' : ''
    return ctx.reply(summaryText(w.state) + note, { reply_markup: dashboardKeyboard() })
  }
  if (data === 'dash:commit') {
    const u = await unlock(chatId)
    const state = working.get(chatId)
    if (!u || !state) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
    await ctx.replyWithChatAction('typing')
    const { txHash } = await saveUserState(u.address, u.signature, state)
    dirty.set(chatId, false)
    return ctx.reply(`Saved to 0G.\n${NETWORK.explorer}/tx/${txHash}`, { reply_markup: dashboardKeyboard() })
  }
  if (data === 'dash:load') {
    const u = await unlock(chatId)
    if (!u) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
    await ctx.replyWithChatAction('typing')
    const loaded = await loadUserState(u.address, u.signature)
    working.set(chatId, loaded ?? emptyState())
    dirty.set(chatId, false)
    return ctx.reply(`Loaded your latest saved data.${DASH_HINT}`, { reply_markup: dashboardKeyboard() })
  }
  if (data === 'dash:versions') {
    const u = await unlock(chatId)
    if (!u) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
    await ctx.replyWithChatAction('typing')
    const history = (await recordHistory(u.address)).slice(0, 10)
    if (!history.length)
      return ctx.reply('No saved versions yet. Tap Save to 0G to create one.', {
        reply_markup: dashboardKeyboard(),
      })
    versionStore.set(chatId, history)
    const kb = new InlineKeyboard()
    history.forEach((v, i) => kb.text(`${savedWhen(v)}${i === 0 ? ' (latest)' : ''}`, `ver:${i}`).row())
    return ctx.reply('Pick a save to restore. Each one is a snapshot you own on 0G.', {
      reply_markup: kb,
    })
  }
  if (data.startsWith('ver:')) {
    const list = versionStore.get(chatId) ?? []
    const v = list[Number(data.slice(4))]
    if (!v) return ctx.reply('That version is no longer available. Open Versions again.', { reply_markup: dashboardKeyboard() })
    const u = await unlock(chatId)
    if (!u) return ctx.reply(NO_WALLET, { reply_markup: walletKeyboard(chatId) })
    await ctx.replyWithChatAction('typing')
    const loaded = await loadUserStateByHash(v.rootHash, u.signature)
    working.set(chatId, loaded ?? emptyState())
    dirty.set(chatId, true)
    return ctx.reply(
      `Restored your save from ${savedWhen(v)}. Tap Save to 0G to make it your latest.${DASH_HINT}`,
      { reply_markup: dashboardKeyboard() },
    )
  }

  if (data === 'confirm:yes') {
    const p = pendings.get(chatId)
    const state = working.get(chatId)
    if (!p || !state) return ctx.reply('Nothing to confirm.')
    const { state: next, applied } = applyActions(state, p.actions, { activeDomain: domainOf(chatId) })
    working.set(chatId, next)
    dirty.set(chatId, true)
    pendings.delete(chatId)
    const verb = p.isDelete ? 'Deleted' : 'Saved'
    return ctx.reply(`${verb}: ${applied.join(', ') || (p.isDelete ? 'done' : 'done')}\n\nTap Save to 0G to keep it.`, {
      reply_markup: dashboardKeyboard(),
    })
  }
  if (data === 'confirm:no') {
    pendings.delete(chatId)
    return ctx.reply('Okay, nothing changed.', { reply_markup: dashboardKeyboard() })
  }
}
