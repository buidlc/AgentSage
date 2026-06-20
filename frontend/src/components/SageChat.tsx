import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useI18n } from '../lib/i18n'
import { streamAsk, type AdvisorMessage } from '../lib/api'
import { plainText, cleanReply, parseNext } from '../lib/text'
import {
  loadChats,
  saveChats,
  titleFrom,
  relativeTime,
  type Conversation,
} from '../lib/chats'

const STORE_KEY = 'agent-sage-chats'
const newId = () => crypto.randomUUID?.() ?? String(Date.now())

export default function SageChat() {
  const { t, lang } = useI18n()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState('')
  const [messages, setMessages] = useState<AdvisorMessage[]>([])
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [suggestions, setSuggestions] = useState<string[]>([])
  const scrollRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    setConversations(loadChats(STORE_KEY))
    setActiveId(newId())
    setMessages([])
  }, [])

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
      saveChats(STORE_KEY, next)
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
      saveChats(STORE_KEY, next)
      return next
    })
    if (id === activeId) {
      setActiveId(newId())
      setMessages([])
    }
  }

  function clearAll() {
    saveChats(STORE_KEY, [])
    setConversations([])
    newChat()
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

    let acc = ''
    try {
      await streamAsk({ message: msg, history, language: lang }, (token) => {
        acc += token
        const shown = plainText(cleanReply(acc))
        setMessages((cur) => {
          const copy = cur.slice()
          const last = copy[copy.length - 1]
          if (last?.role === 'assistant') copy[copy.length - 1] = { ...last, content: shown }
          return copy
        })
      })
      const reply = plainText(cleanReply(acc)).trim() || t('advisorOffline')
      const final: AdvisorMessage[] = [...next, { role: 'assistant', content: reply }]
      setMessages(final)
      persist(activeId, final)
      setSuggestions(parseNext(acc))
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
  const waiting =
    streaming &&
    messages[messages.length - 1]?.role === 'assistant' &&
    !messages[messages.length - 1]?.content

  return (
    <div className="mt-10 rounded-3xl border border-line bg-surface/30 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[11px] uppercase tracking-[0.18em] text-sage">
          <span className={`h-2 w-2 rounded-full bg-sage ${streaming ? 'animate-pulse-soft' : ''}`} />
          {streaming ? t('typing') : 'sage'}
        </span>
        <div className="flex items-center gap-4 text-xs">
          <button
            onClick={() => setShowHistory((s) => !s)}
            className={`transition hover:text-bone ${showHistory ? 'text-bone' : 'text-muted'}`}
          >
            {t('askHistory')}
            {conversations.length > 0 && ` (${conversations.length})`}
          </button>
          <button onClick={newChat} className="text-muted transition hover:text-bone">
            {t('askNewChat')}
          </button>
        </div>
      </div>

      {showHistory ? (
        <div className="mt-6 min-h-[260px]">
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
      ) : (
        <>
          <div ref={scrollRef} className="mt-6 max-h-[50dvh] min-h-[220px] overflow-y-auto pr-1 sm:max-h-[440px]">
            {empty ? (
              <div className="max-w-2xl">
                <p className="text-sm leading-relaxed text-bone-dim">{t('askIntro')}</p>
              </div>
            ) : (
              <div className="space-y-6">
                <AnimatePresence initial={false}>
                  {messages.map((m, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25 }}
                    >
                      <p
                        className={`text-[11px] uppercase tracking-[0.18em] ${
                          m.role === 'user' ? 'text-muted' : 'text-sage'
                        }`}
                      >
                        {m.role === 'user' ? t('askYou') : t('askSage')}
                      </p>
                      <p
                        className={`mt-1.5 whitespace-pre-wrap text-sm leading-relaxed ${
                          m.role === 'user' ? 'text-bone' : 'text-bone-dim'
                        }`}
                      >
                        {i === messages.length - 1 && waiting ? (
                          <span className="text-muted">{t('typing')}</span>
                        ) : (
                          m.content
                        )}
                      </p>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {!streaming && suggestions.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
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
            className="mt-5 flex items-end gap-2 rounded-2xl border border-line bg-surface/60 px-3 py-2 transition focus-within:border-brass/40"
          >
            <textarea
              ref={taRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder={t('askPlaceholder')}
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

          <p className="mt-3 text-center text-xs text-sage">{t('askPublicNote')}</p>
        </>
      )}
    </div>
  )
}
