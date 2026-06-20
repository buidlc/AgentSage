export function userId(): string {
  let id = localStorage.getItem('agent-sage-uid')
  if (!id) {
    id = crypto.randomUUID?.() ?? String(Date.now())
    localStorage.setItem('agent-sage-uid', id)
  }
  return id
}

function normalizeBase(raw: string): string {
  const v = (raw ?? '').trim().replace(/\/+$/, '')
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

export const API_BASE = normalizeBase(import.meta.env.VITE_API_URL ?? '')

export interface AdvisorMessage {
  role: 'user' | 'assistant'
  content: string
}

export class AdvisorUnavailable extends Error {}

export function ownerKey(address: string | null): string {
  return address ?? userId()
}

async function jsonOrThrow(res: Response, fallback = 'Something went wrong. Please try again.') {
  const text = await res.text().catch(() => '')
  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = null
  }
  if (!res.ok) {
    throw new Error(data?.error || fallback)
  }
  if (data === null) {
    throw new Error(fallback)
  }
  return data
}

export interface RecordsResult {
  address: string
  rootHash: string | null
  storageUrl?: string
  txHash?: string
  txUrl?: string
  vault?: string
  updateCount: number
  totalUpdates: number
  state?: unknown
}

export async function saveRecords(key: string, state: unknown): Promise<RecordsResult> {
  const res = await fetch(`${API_BASE}/api/records`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, state }),
  })
  return jsonOrThrow(res, 'Couldn’t save your data. Please try again.')
}

export interface UploadResult {
  address: string
  rootHash: string
  storageUrl: string
}

export async function uploadRecords(key: string, state: unknown): Promise<UploadResult> {
  const res = await fetch(`${API_BASE}/api/records/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, state }),
  })
  return jsonOrThrow(res, 'Couldn’t save your data. Please try again.')
}

export interface StatsResult {
  address: string
  rootHash: string | null
  vault?: string
  updateCount: number
  totalUpdates: number
}

export async function fetchRecordStats(key: string): Promise<StatsResult> {
  const res = await fetch(`${API_BASE}/api/records/${encodeURIComponent(key)}/stats`)
  return jsonOrThrow(res)
}

export async function loadRecords(key: string): Promise<RecordsResult> {
  const res = await fetch(`${API_BASE}/api/records/${encodeURIComponent(key)}`)
  return jsonOrThrow(res, 'Couldn’t load your data. Please try again.')
}

export interface CommitVersion {
  rootHash: string
  index: number
  txHash: string
  time?: number
}

export async function fetchRecordHistory(key: string): Promise<CommitVersion[]> {
  try {
    const res = await fetch(`${API_BASE}/api/records/${encodeURIComponent(key)}/history`)
    const data = await jsonOrThrow(res)
    return Array.isArray(data?.history) ? data.history : []
  } catch {
    return []
  }
}

export async function loadRecordBlob(rootHash: string): Promise<unknown> {
  const res = await fetch(`${API_BASE}/api/records/blob/${encodeURIComponent(rootHash)}`)
  const data = await jsonOrThrow(res, 'Couldn’t load that version. Please try again.')
  return data?.state
}

export async function tidyText(text: string, language?: string): Promise<string> {
  try {
    const res = await fetch(`${API_BASE}/api/tidy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language }),
    })
    const data = await jsonOrThrow(res)
    return typeof data?.text === 'string' && data.text.trim() ? data.text : text
  } catch {
    return text
  }
}

export async function createTelegramLink(address: string, signature: string): Promise<string> {
  const res = await fetch(`${API_BASE}/api/telegram/weblink`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ address, signature }),
  })
  const data = await jsonOrThrow(res, 'Couldn’t start the Telegram link. Please try again.')
  return String(data?.token ?? '')
}

export async function telegramStatus(address: string, signature: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/telegram/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, signature }),
    })
    const data = await jsonOrThrow(res)
    return !!data?.linked
  } catch {
    return false
  }
}

export async function unlinkTelegram(address: string, signature: string): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/telegram/unlink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ address, signature }),
    })
  } catch {}
}

export async function streamAsk(
  payload: { message: string; history: AdvisorMessage[]; language: string },
  onToken: (text: string) => void,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/ask`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok || !res.body) {
    throw new Error('Something went wrong. Please try again.')
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const text = decoder.decode(value, { stream: true })
    if (text) onToken(text)
  }
}

export async function streamAdvisor(
  payload: {
    key: string
    message: string
    history: AdvisorMessage[]
    snapshot: unknown
  },
  onToken: (text: string) => void,
): Promise<void> {
  const res = await fetch(`${API_BASE}/api/advisor`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })

  if (res.status === 503) throw new AdvisorUnavailable('advisor not configured')
  if (!res.ok || !res.body) throw new Error(`advisor ${res.status}`)

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const text = decoder.decode(value, { stream: true })
    if (text) onToken(text)
  }
}
