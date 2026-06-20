import { ethers } from 'ethers'
import { createRequire } from 'node:module'
import { NETWORK, PRIVATE_KEY } from '../config'

const require = createRequire(import.meta.url)
const { createZGComputeNetworkBroker } =
  require('@0gfoundation/0g-compute-ts-sdk') as typeof import('@0gfoundation/0g-compute-ts-sdk')

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

type Broker = Awaited<ReturnType<typeof createZGComputeNetworkBroker>>

const RESPONSE_TIMEOUT_MS = 30_000

let brokerPromise: Promise<Broker> | null = null
let readyPromise: Promise<void> | null = null
let chatProviders: string[] = []
let discovered = false
let cursor = 0
let providerAddress: string | null = null
let endpoint: string | null = null
let model: string | null = null
let ready = false

function broker() {
  if (!brokerPromise) {
    const provider = new ethers.JsonRpcProvider(NETWORK.rpc)
    const wallet = new ethers.Wallet(PRIVATE_KEY, provider)
    brokerPromise = createZGComputeNetworkBroker(wallet)
  }
  return brokerPromise
}

async function discover() {
  const b = await broker()
  const services = await b.inference.listService()
  if (!services.length) throw new Error('no 0G Compute inference providers available')
  const chat = services.filter((s: any) => (s.serviceType ?? '').toLowerCase().includes('chat'))
  chatProviders = (chat.length ? chat : services)
    .map((s: any) => s.provider ?? s.providerAddress)
    .filter(Boolean)
  discovered = true
  cursor = 0
}

async function selectCurrent() {
  const b = await broker()
  providerAddress = chatProviders[cursor % chatProviders.length]
  await b.inference.acknowledgeProviderSigner(providerAddress)
  const meta = await b.inference.getServiceMetadata(providerAddress)
  endpoint = meta.endpoint
  model = meta.model
  ready = true
}

function ensureReady() {
  if (ready) return Promise.resolve()
  if (!readyPromise) {
    readyPromise = (async () => {
      if (!discovered) await discover()
      await selectCurrent()
    })().catch((e) => {
      readyPromise = null
      throw e
    })
  }
  return readyPromise
}

function rotate() {
  ready = false
  readyPromise = null
  cursor++
  if (chatProviders.length && cursor >= chatProviders.length) {
    discovered = false
    cursor = 0
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export class ComputeBusyError extends Error {
  constructor() {
    super('compute busy')
    this.name = 'ComputeBusyError'
  }
}

async function openChat(
  messages: ChatMessage[],
  stream: boolean,
): Promise<{ res: Response; b: Broker }> {
  const rotations = Math.max(1, Math.min(chatProviders.length || 1, 3))
  const maxAttempts = rotations + 3 // extra budget for rate-limit backoffs
  let lastErr: unknown
  let rateLimited = false
  for (let i = 0; i < maxAttempts; i++) {
    try {
      await ensureReady()
      const b = await broker()
      const last = messages[messages.length - 1]?.content ?? ''
      const headers = await b.inference.getRequestHeaders(providerAddress!, last)
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), RESPONSE_TIMEOUT_MS)
      const res = await fetch(`${endpoint}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(stream ? { model, messages, stream: true } : { model, messages }),
        signal: ctrl.signal,
      }).finally(() => clearTimeout(timer))

      if (res.status === 429) {
        await res.text().catch(() => {})
        rateLimited = true
        await sleep(3500)
        continue // retry the same provider after the limit window
      }
      if (!res.ok || (stream && !res.body)) {
        const text = await res.text().catch(() => '')
        throw new Error(`0G inference ${res.status}: ${text}`)
      }
      return { res, b }
    } catch (e) {
      lastErr = e
      rotate()
    }
  }
  if (rateLimited) throw new ComputeBusyError()
  throw lastErr instanceof Error ? lastErr : new Error('0G inference unavailable')
}

export async function chat(messages: ChatMessage[]): Promise<string> {
  const { res, b } = await openChat(messages, false)
  const data: any = await res.json()
  const content: string = data?.choices?.[0]?.message?.content ?? ''
  try {
    await b.inference.processResponse(providerAddress!, data?.id, content)
  } catch {}
  return content
}

export async function* streamChat(messages: ChatMessage[]): AsyncGenerator<string> {
  const { res, b } = await openChat(messages, true)

  if (!(res.headers.get('content-type') ?? '').includes('text/event-stream')) {
    const data: any = await res.json()
    const content: string = data?.choices?.[0]?.message?.content ?? ''
    if (content) yield content
    try {
      await b.inference.processResponse(providerAddress!, data?.id, content)
    } catch {}
    return
  }

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let full = ''
  let id: string | undefined
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const payload = trimmed.slice(5).trim()
      if (payload === '[DONE]') continue
      try {
        const json: any = JSON.parse(payload)
        id = id ?? json?.id
        const delta: string = json?.choices?.[0]?.delta?.content ?? ''
        if (delta) {
          full += delta
          yield delta
        }
      } catch {}
    }
  }
  try {
    await b.inference.processResponse(providerAddress!, id, full)
  } catch {}
}

export async function listProviders() {
  const b = await broker()
  return b.inference.listService()
}

export function computeInfo() {
  return { ready, providerAddress, model, endpoint }
}

export async function computeBalance(): Promise<{
  available: string
  total: string
  mainAccount: string
  inProviders: string
} | null> {
  try {
    const b = await broker()
    const ledger = await b.ledger.getLedger()
    let sub = 0n
    try {
      const providers = await b.ledger.getProvidersWithBalance('inference')
      for (const [, bal] of providers) sub += bal
    } catch {}
    const main = ledger.availableBalance as bigint
    return {
      available: ethers.formatEther(main + sub),
      total: ethers.formatEther(ledger.totalBalance),
      mainAccount: ethers.formatEther(main),
      inProviders: ethers.formatEther(sub),
    }
  } catch (e) {
    console.error('computeBalance failed', e)
    return null
  }
}
