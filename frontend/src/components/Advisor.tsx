import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useSage } from '../lib/store'
import { useI18n } from '../lib/i18n'
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  byCategory,
  formatMoney,
  summarize,
  ymd,
} from '../lib/finance'
import { streamAdvisor, tidyText, userId, type AdvisorMessage } from '../lib/api'
import { findDomain } from '../lib/domains'
import { parseIntents } from '../lib/intents'
import { plainText, parseNext } from '../lib/text'
import {
  loadChats,
  saveChats,
  titleFrom,
  relativeTime,
  type Conversation,
} from '../lib/chats'
import type { SageState } from '../types'

interface SageAction {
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

const newId = () => crypto.randomUUID?.() ?? String(Date.now())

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

function parseActions(full: string): SageAction[] {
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

function cleanReply(text: string): string {
  let out = text
  const tag = out.search(/<(?:actions|next|suggestions)\b/i)
  if (tag !== -1) out = out.slice(0, tag)
  const bracketTag = out.search(/\[(?:actions?|next|suggest(?:ion)?s?|follow[-\s]?ups?|options?)\]/i)
  if (bracketTag !== -1) out = out.slice(0, bracketTag)
  const machine = out.search(/<[a-z][\w-]*>\s*[[{]/i)
  if (machine !== -1) out = out.slice(0, machine)
  const partial = out.match(/<(?:a(?:c(?:t(?:i(?:o(?:n(?:s)?)?)?)?)?)?|n(?:e(?:x(?:t)?)?)?|s(?:u(?:g(?:g(?:e(?:s(?:t(?:i(?:o(?:n(?:s)?)?)?)?)?)?)?)?)?)?)?$/i)
  if (partial && partial.index !== undefined) out = out.slice(0, partial.index)
  out = out.replace(/```[\s\S]*?```/g, '').replace(/```[a-z]*\s*$/i, '')
  const spans = jsonSpans(out).filter((s) => /"type"\s*:/.test(s.raw))
  for (let i = spans.length - 1; i >= 0; i--) {
    out = out.slice(0, spans[i].start) + out.slice(spans[i].end)
  }
  out = out.replace(/^[ \t]*(json|javascript|js)[ \t]*$/gim, '')
  return out.replace(/\n{3,}/g, '\n\n').trimEnd()
}

function SageMark({ live = false }: { live?: boolean }) {
  return (
    <span className="relative flex h-7 w-7 shrink-0 items-center justify-center">
      <span className="absolute inset-0 rounded-full bg-sage/25 blur-[6px]" />
      <span
        className={`relative h-3 w-3 rounded-full bg-sage ${live ? 'animate-pulse-soft' : ''}`}
      />
    </span>
  )
}

export default function Advisor({
  address,
  domain,
}: {
  address: string | null
  domain?: { id: string; label: string }
}) {
  const { state, addTransaction, setBudget, addEntry, clearData, importState } = useSage()
  const { t, lang } = useI18n()
  const [messages, setMessages] = useState<AdvisorMessage[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const [pending, setPending] = useState<{ actions: SageAction[]; labels: string[] } | null>(null)
  const [undo, setUndo] = useState<{ snapshot: SageState; label: string } | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const stateRef = useRef(state)
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cur = state.profile.currency
  const domainId = domain?.id ?? 'finance'
  const storeKey = `agent-sage-advisor:${address ?? 'guest'}:${domainId}`

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    setConversations(loadChats(storeKey))
    setActiveId(newId())
    setMessages([])
    setSuggestions([])
    setShowHistory(false)
  }, [storeKey])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    const ta = taRef.current
    if (!ta) return
    ta.style.height = 'auto'
    ta.style.height = `${Math.min(ta.scrollHeight, 160)}px`
  }, [input])

  function persist(id: string, msgs: AdvisorMessage[]) {
    setConversations((prev) => {
      const convo: Conversation = {
        id,
        title: titleFrom(msgs),
        messages: msgs,
        updatedAt: Date.now(),
      }
      const next = [convo, ...prev.filter((c) => c.id !== id)].sort(
        (a, b) => b.updatedAt - a.updatedAt,
      )
      saveChats(storeKey, next)
      return next
    })
  }

  function newChat() {
    setShowHistory(false)
    setActiveId(newId())
    setMessages([])
    setInput('')
    setSuggestions([])
  }

  function openChat(id: string) {
    const c = conversations.find((x) => x.id === id)
    if (!c) return
    setActiveId(id)
    setMessages(c.messages)
    setShowHistory(false)
    setSuggestions([])
  }

  function deleteChat(id: string) {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id)
      saveChats(storeKey, next)
      return next
    })
    if (id === activeId) {
      setActiveId(newId())
      setMessages([])
    }
  }

  function clearAll() {
    saveChats(storeKey, [])
    setConversations([])
    newChat()
  }

  function looksLikeInstruction(msg: string): boolean {
    const m = msg.toLowerCase()
    const verbs =
      /\b(log|record|add|set|save|track|spent|spend|paid|pay|bought|buy|earned|earn|received|got paid|delete|clear|remove|reset|wipe|budget)\b/
    if (!verbs.test(m)) return false
    const questionStart = /^\s*(how|what|why|when|where|which|who|should|can|could|would|is|are|do|does|did|am)\b/
    if (m.trim().endsWith('?') && questionStart.test(m)) return false
    return true
  }

  function applyActions(actions: SageAction[], userMsg: string | null): string[] {
    if (userMsg !== null && !looksLikeInstruction(userMsg)) return []
    const applied: string[] = []
    for (const a of actions) {
      if (a.type === 'set_budget') {
        const category = String(a.category ?? '')
        const limit = Number(a.limit)
        if (EXPENSE_CATEGORIES.includes(category) && limit > 0) {
          setBudget(category, limit)
          applied.push(`${category} ${formatMoney(limit, cur)}`)
        }
      } else if (a.type === 'add_transaction') {
        const amount = Number(a.amount)
        const txType = a.txType === 'income' ? 'income' : 'expense'
        if (amount > 0) {
          const cats = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
          const category = cats.includes(String(a.category)) ? String(a.category) : 'Other'
          const note = a.note?.toString().trim() || category
          addTransaction({ type: txType, amount, category, note, date: ymd(new Date()) })
          applied.push(`${txType === 'income' ? '+' : '−'}${formatMoney(amount, cur)} ${category}`)
        }
      } else if (a.type === 'add_entry') {
        const text = a.text?.toString().trim()
        const fallback = domainId === 'finance' ? 'notes' : domainId
        const domain = String(a.domain ?? fallback).toLowerCase()
        if (text) {
          const amount = Number(a.amount)
          addEntry({
            domain,
            text,
            date: ymd(new Date()),
            amount: Number.isFinite(amount) ? amount : undefined,
            unit: a.unit?.toString().trim() || undefined,
          })
          applied.push(`${findDomain(domain).label}: ${text}`)
        }
      } else if (a.type === 'clear_data') {
        const scope = String(a.scope ?? 'all').toLowerCase()
        const what = a.what?.toString().toLowerCase()
        const category = a.category?.toString().trim() || undefined
        clearData({ scope, what, category })
        const parts: string[] = []
        if (category) parts.push(category)
        if (what) parts.push(what)
        const target =
          scope === 'all' || scope === 'everything'
            ? 'all data'
            : parts.length
              ? parts.join(' ')
              : scope === 'finance'
                ? 'finance data'
                : `${findDomain(scope).label} data`
        applied.push(`Cleared ${target}`)
      }
    }
    return applied
  }

  function describeActions(actions: SageAction[]): { actions: SageAction[]; labels: string[] } {
    const valid: SageAction[] = []
    const labels: string[] = []
    for (const a of actions) {
      if (a.type === 'set_budget') {
        const category = String(a.category ?? '')
        const limit = Number(a.limit)
        if (EXPENSE_CATEGORIES.includes(category) && limit > 0) {
          valid.push(a)
          labels.push(`Budget ${category} ${formatMoney(limit, cur)}`)
        }
      } else if (a.type === 'add_transaction') {
        const amount = Number(a.amount)
        if (amount > 0) {
          const txType = a.txType === 'income' ? 'income' : 'expense'
          const cats = txType === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
          const category = cats.includes(String(a.category)) ? String(a.category) : 'Other'
          valid.push(a)
          labels.push(`${txType === 'income' ? '+' : '−'}${formatMoney(amount, cur)} ${category}`)
        }
      } else if (a.type === 'add_entry') {
        const text = a.text?.toString().trim()
        if (text) {
          const fallback = domainId === 'finance' ? 'notes' : domainId
          const domain = String(a.domain ?? fallback).toLowerCase()
          valid.push(a)
          labels.push(`${findDomain(domain).label}: ${text}`)
        }
      } else if (a.type === 'clear_data') {
        const scope = String(a.scope ?? 'all').toLowerCase()
        const what = a.what?.toString().toLowerCase()
        const category = a.category?.toString().trim()
        const parts = [category, what].filter(Boolean)
        const target =
          scope === 'all' || scope === 'everything'
            ? 'all your data'
            : parts.length
              ? parts.join(' ')
              : scope === 'finance'
                ? 'finance data'
                : `${findDomain(scope).label} data`
        valid.push(a)
        labels.push(`Delete ${target}`)
      }
    }
    return { actions: valid, labels }
  }

  const pendingIsDelete = !!pending && pending.actions.every((a) => a.type === 'clear_data')

  function confirmPending() {
    if (!pending) return
    const before = stateRef.current
    const applied = applyActions(pending.actions, null)
    setPending(null)
    if (applied.length) {
      setUndo({ snapshot: before, label: applied.join(' · ') })
      clearTimeout(undoTimer.current)
      undoTimer.current = setTimeout(() => setUndo(null), 9000)
    }
  }

  async function send(text: string) {
    const msg = text.trim()
    if (!msg || streaming) return

    const history = messages
    const next: AdvisorMessage[] = [...history, { role: 'user', content: msg }]
    setMessages([...next, { role: 'assistant', content: '' }])
    setInput('')
    setStreaming(true)
    setSuggestions([])
    setPending(null)

    const localDesc = describeActions(parseIntents(msg, domainId) as SageAction[])

    const snapshot = {
      profile: state.profile,
      language: lang,
      activeDomain: domainId,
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

    const setAssistant = (updater: (prev: string) => string) =>
      setMessages((cur) => {
        const copy = cur.slice()
        const last = copy[copy.length - 1]
        if (last?.role === 'assistant') copy[copy.length - 1] = { ...last, content: updater(last.content) }
        return copy
      })

    let acc = ''
    try {
      await streamAdvisor(
        { key: address ?? userId(), message: msg, history, snapshot },
        (token) => {
          acc += token
          setAssistant(() => plainText(cleanReply(acc)))
        },
      )
      const reply = plainText(cleanReply(acc)).trim() || t('advisorOffline')
      const final: AdvisorMessage[] = [...next, { role: 'assistant', content: reply }]
      setMessages(final)
      persist(activeId, final)
      setSuggestions(parseNext(acc))

      let toAdd = localDesc
      if (!toAdd.actions.length && looksLikeInstruction(msg)) {
        toAdd = describeActions(parseActions(acc))
      }
      if (toAdd.actions.length) {
        const cleaned = await Promise.all(
          toAdd.actions.map(async (a) =>
            a.type === 'add_entry' && a.text ? { ...a, text: await tidyText(a.text, lang) } : a,
          ),
        )
        setPending(describeActions(cleaned))
      }
    } catch {
      const final: AdvisorMessage[] = [...next, { role: 'assistant', content: t('advisorOffline') }]
      setMessages(final)
      persist(activeId, final)
    } finally {
      setStreaming(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    send(input)
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send(input)
    }
  }

  const empty = messages.length === 0
  const lastAssistantStreaming = streaming && messages[messages.length - 1]?.role === 'assistant'
  const waiting = lastAssistantStreaming && !messages[messages.length - 1].content

  return (
    <section className="rounded-3xl border border-line bg-surface/30 p-5 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <SageMark live={streaming} />
          <div className="leading-tight">
            <div className="flex items-center text-lg text-bone">
              <span className="text-sage">sage</span>
              <span className="text-white">//</span>
              <span className="ml-0.5 animate-blink text-white">_</span>
            </div>
            <div className="text-[11px] uppercase tracking-[0.16em] text-muted">
              {streaming ? t('thinking') : t('advisor')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <button
            onClick={() => setShowHistory((s) => !s)}
            disabled={streaming}
            className={`transition enabled:hover:text-bone disabled:opacity-40 ${showHistory ? 'text-bone' : 'text-muted'}`}
          >
            {t('askHistory')}
            {conversations.length > 0 && ` (${conversations.length})`}
          </button>
          <button
            onClick={newChat}
            disabled={streaming}
            className="text-muted transition enabled:hover:text-bone disabled:opacity-40"
          >
            {t('askNewChat')}
          </button>
        </div>
      </header>

      <div className="mt-5 flex h-[60dvh] min-h-[20rem] flex-col">
        {showHistory ? (
          <div className="flex-1 overflow-y-auto pr-1">
            <div className="mx-auto w-full max-w-3xl">
              {conversations.length === 0 ? (
                <p className="text-sm text-muted">{t('askEmptyHistory')}</p>
              ) : (
                <>
                  <ul className="space-y-1">
                    {conversations.map((c) => (
                      <li key={c.id} className="group flex items-center justify-between gap-3 py-1.5">
                        <button onClick={() => openChat(c.id)} className="min-w-0 flex-1 text-left">
                          <span className="block truncate text-sm text-bone-dim transition group-hover:text-bone">
                            {c.title}
                          </span>
                          <span className="text-[11px] text-muted">{relativeTime(c.updatedAt)}</span>
                        </button>
                        <button
                          onClick={() => deleteChat(c.id)}
                          aria-label={t('askDelete')}
                          className="shrink-0 px-2 text-sm text-muted transition hover:text-clay"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button
                    onClick={clearAll}
                    className="mt-5 text-xs text-muted transition hover:text-clay"
                  >
                    {t('askClearAll')}
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 overflow-y-auto pr-1">
              <div className="mx-auto w-full max-w-3xl space-y-4">
                {empty ? (
                  <p className="max-w-[52ch] text-sm leading-relaxed text-bone-dim">{t('advisorIntro')}</p>
                ) : (
                  <AnimatePresence initial={false}>
                    {messages.map((m, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        className={`flex items-start gap-2.5 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}
                      >
                        {m.role === 'assistant' && (
                          <SageMark live={i === messages.length - 1 && lastAssistantStreaming} />
                        )}
                        <div
                          className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                            m.role === 'user'
                              ? 'rounded-tr-sm bg-brass/15 text-bone'
                              : 'rounded-tl-sm bg-surface text-bone-dim'
                          }`}
                        >
                          {i === messages.length - 1 && waiting ? (
                            <span className="inline-flex gap-1 py-1">
                              <Dot delay={0} />
                              <Dot delay={0.2} />
                              <Dot delay={0.4} />
                            </span>
                          ) : (
                            <>
                              {m.content}
                              {i === messages.length - 1 && lastAssistantStreaming && m.content && (
                                <span className="ml-0.5 inline-block h-3.5 w-[2px] -translate-y-px animate-pulse-soft bg-sage align-middle" />
                              )}
                            </>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                )}
              </div>
            </div>

            {empty && (
              <div className="mx-auto mt-4 flex w-full max-w-3xl flex-wrap gap-1.5">
                {[t('suggest1'), t('suggest2'), t('suggest3')].map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-line px-3 py-1.5 text-xs text-bone-dim transition hover:border-brass/40 hover:text-brass-soft"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {!streaming && pending && (
              <div
                className={`mx-auto mt-4 w-full max-w-3xl rounded-2xl border p-4 ${
                  pendingIsDelete ? 'border-clay/40 bg-clay/5' : 'border-sage/30 bg-sage/5'
                }`}
              >
                <p
                  className={`text-xs uppercase tracking-[0.16em] ${
                    pendingIsDelete ? 'text-clay' : 'text-sage'
                  }`}
                >
                  {pendingIsDelete ? t('reviewToDelete') : t('reviewToAdd')}
                </p>
                <ul className="mt-3 space-y-1.5">
                  {pending.labels.map((l, i) => (
                    <li key={i} className="flex items-center gap-2 text-sm text-bone">
                      <span
                        className={`h-1 w-1 shrink-0 rounded-full ${pendingIsDelete ? 'bg-clay' : 'bg-sage'}`}
                      />
                      {l}
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex gap-2">
                  <button
                    onClick={confirmPending}
                    className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                      pendingIsDelete
                        ? 'bg-clay text-white hover:bg-clay/90'
                        : 'bg-white text-bg hover:bg-white/90'
                    }`}
                  >
                    {pendingIsDelete ? t('delete') : pending.actions.length > 1 ? t('addAll') : t('add')}
                  </button>
                  <button
                    onClick={() => setPending(null)}
                    className="rounded-xl border border-line px-4 py-2 text-sm text-muted transition hover:text-bone"
                  >
                    {t('dismiss')}
                  </button>
                </div>
              </div>
            )}

            {!empty && !streaming && suggestions.length > 0 && (
              <div className="mx-auto mt-4 flex w-full max-w-3xl flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-line px-3 py-1.5 text-xs text-bone-dim transition hover:border-sage/40 hover:text-sage"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            <form
              onSubmit={onSubmit}
              className="mx-auto mt-4 flex w-full max-w-3xl items-end gap-2 rounded-2xl border border-line bg-surface/60 px-3 py-2 transition focus-within:border-brass/40"
            >
              <textarea
                ref={taRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                placeholder={t('advisorPlaceholder')}
                className="max-h-40 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed text-bone outline-none placeholder:text-muted"
              />
              <button
                type="submit"
                disabled={streaming || !input.trim()}
                className="shrink-0 rounded-xl bg-white px-4 py-2 text-sm font-medium text-bg transition enabled:hover:bg-white/90 disabled:opacity-40"
              >
                {t('send')}
              </button>
            </form>
          </>
        )}
      </div>

      <AnimatePresence>
        {undo && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-6 left-1/2 z-50 flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-full border border-line bg-surface px-4 py-2.5 text-sm shadow-xl"
          >
            <span className="shrink-0 text-bone-dim">{t('sageApplied')}:</span>
            <span className="truncate text-bone">{undo.label}</span>
            <button
              onClick={() => {
                importState(undo.snapshot)
                setUndo(null)
              }}
              className="shrink-0 rounded-full bg-white px-3 py-1 text-xs font-medium text-bg transition hover:bg-white/90"
            >
              {t('undoLabel')}
            </button>
            <button
              onClick={() => setUndo(null)}
              aria-label="Dismiss"
              className="shrink-0 px-1 text-muted transition hover:text-bone"
            >
              ×
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function Dot({ delay }: { delay: number }) {
  return (
    <motion.span
      className="h-1.5 w-1.5 rounded-full bg-muted"
      animate={{ opacity: [0.3, 1, 0.3] }}
      transition={{ duration: 1.1, repeat: Infinity, delay }}
    />
  )
}
