import { keyFromSecret } from './crypto'
import { signMessage } from './wallet'
import { userId } from './api'

export const UNLOCK_MESSAGE = 'Agent Sage: unlock and own my data.'
const SIG_MSG = UNLOCK_MESSAGE
const TTL_MS = 4 * 60 * 60 * 1000

interface Cached {
  key: CryptoKey
  exp: number
}

const keyCache = new Map<string, Cached>()

function idFor(address: string | null): string {
  return address ? address.toLowerCase() : `guest:${userId()}`
}

export async function getDataKey(address: string | null): Promise<CryptoKey> {
  const id = idFor(address)
  const now = Date.now()
  const cached = keyCache.get(id)
  if (cached && cached.exp > now) return cached.key

  let secret: string
  let exp = now + TTL_MS

  if (address) {
    const slot = `agent-sage-unlock:${address.toLowerCase()}`
    let stored: { sig: string; exp: number } | null = null
    try {
      const raw = sessionStorage.getItem(slot)
      stored = raw ? JSON.parse(raw) : null
    } catch {}

    if (stored?.sig && stored.exp > now) {
      secret = stored.sig
      exp = stored.exp
    } else {
      secret = await signMessage(SIG_MSG)
      exp = now + TTL_MS
      try {
        sessionStorage.setItem(slot, JSON.stringify({ sig: secret, exp }))
      } catch {}
    }
  } else {
    secret = id
  }

  const key = await keyFromSecret(secret)
  keyCache.set(id, { key, exp })
  return key
}

export function clearDataKey(address: string | null) {
  const id = idFor(address)
  keyCache.delete(id)
  if (address) sessionStorage.removeItem(`agent-sage-unlock:${address.toLowerCase()}`)
}

export function getCachedUnlockSignature(address: string): string | null {
  try {
    const raw = sessionStorage.getItem(`agent-sage-unlock:${address.toLowerCase()}`)
    const stored = raw ? (JSON.parse(raw) as { sig: string; exp: number }) : null
    if (stored?.sig && stored.exp > Date.now()) return stored.sig
  } catch {}
  return null
}

export async function getUnlockSignature(address: string): Promise<string> {
  const slot = `agent-sage-unlock:${address.toLowerCase()}`
  try {
    const raw = sessionStorage.getItem(slot)
    const stored = raw ? (JSON.parse(raw) as { sig: string; exp: number }) : null
    if (stored?.sig && stored.exp > Date.now()) return stored.sig
  } catch {}
  const sig = await signMessage(SIG_MSG)
  try {
    sessionStorage.setItem(slot, JSON.stringify({ sig, exp: Date.now() + TTL_MS }))
  } catch {}
  return sig
}
