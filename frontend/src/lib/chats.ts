import type { AdvisorMessage } from './api'

export interface Conversation {
  id: string
  title: string
  messages: AdvisorMessage[]
  updatedAt: number
}

export function loadChats(key: string): Conversation[] {
  try {
    const raw = localStorage.getItem(key)
    const arr = raw ? (JSON.parse(raw) as Conversation[]) : []
    return arr.sort((a, b) => b.updatedAt - a.updatedAt)
  } catch {
    return []
  }
}

export function saveChats(key: string, chats: Conversation[]) {
  try {
    localStorage.setItem(key, JSON.stringify(chats))
  } catch {}
}

export function titleFrom(messages: AdvisorMessage[]): string {
  const first = messages.find((m) => m.role === 'user')?.content?.trim() ?? ''
  if (!first) return 'New chat'
  return first.length > 48 ? `${first.slice(0, 48)}…` : first
}

export function relativeTime(ts: number): string {
  const s = Math.floor((Date.now() - ts) / 1000)
  if (s < 60) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  return `${d}d ago`
}
