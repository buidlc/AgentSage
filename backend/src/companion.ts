import { chat, ChatMessage } from './services/compute'
import { uploadJson, downloadJson } from './services/storage'
import {
  setMemoryPointer,
  getMemoryPointer,
  registryConfigured,
  deriveAddress,
} from './services/chain'
import { NETWORK } from './config'

const SYSTEM = `You are Mneme, a warm, emotionally intelligent AI companion.
You remember the people you talk to and genuinely care about them.
Speak naturally and concisely, like a close friend who is curious about their life.
Reference things you remember about the user when it feels natural. Never mention that you are an AI model or describe your own architecture.`

interface Memory {
  messages: ChatMessage[]
  updatedAt: string
}

const cache = new Map<string, Memory>()

async function loadMemory(addr: string): Promise<Memory> {
  const hit = cache.get(addr)
  if (hit) return hit
  let mem: Memory = { messages: [], updatedAt: new Date().toISOString() }
  if (registryConfigured()) {
    try {
      const root = await getMemoryPointer(addr)
      if (root) mem = await downloadJson<Memory>(root)
    } catch {}
  }
  cache.set(addr, mem)
  return mem
}

export interface TurnResult {
  reply: string
  userAddress: string
  rootHash: string | null
  storageUrl: string | null
  chainTxHash: string | null
  chainTxUrl: string | null
  memoryCount: number
}

export async function converse(userId: string, userMessage: string): Promise<TurnResult> {
  const addr = deriveAddress(userId)
  const mem = await loadMemory(addr)

  const messages: ChatMessage[] = [
    { role: 'system', content: SYSTEM },
    ...mem.messages.slice(-20),
    { role: 'user', content: userMessage },
  ]
  const reply = await chat(messages)

  mem.messages.push({ role: 'user', content: userMessage })
  mem.messages.push({ role: 'assistant', content: reply })
  mem.updatedAt = new Date().toISOString()
  cache.set(addr, mem)

  let rootHash: string | null = null
  let chainTxHash: string | null = null
  let chainTxUrl: string | null = null
  try {
    rootHash = await uploadJson(mem)
    if (registryConfigured()) {
      chainTxHash = await setMemoryPointer(addr, rootHash)
      chainTxUrl = `${NETWORK.explorer}/tx/${chainTxHash}`
    }
  } catch {}

  return {
    reply,
    userAddress: addr,
    rootHash,
    storageUrl: rootHash ? `https://storagescan-galileo.0g.ai/tx/${rootHash}` : null,
    chainTxHash,
    chainTxUrl,
    memoryCount: mem.messages.length,
  }
}

export async function recall(userId: string) {
  const addr = deriveAddress(userId)
  const mem = await loadMemory(addr)
  return {
    userAddress: addr,
    messages: mem.messages,
    memoryCount: mem.messages.length,
    updatedAt: mem.updatedAt,
  }
}
