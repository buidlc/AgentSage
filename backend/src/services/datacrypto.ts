import { webcrypto as wc } from 'node:crypto'

export interface Envelope {
  v: 1
  iv: string
  data: string
}

function bufToB64(buf: ArrayBufferLike): string {
  return Buffer.from(new Uint8Array(buf)).toString('base64')
}

function b64ToBuf(b64: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(b64, 'base64')
  const bytes = new Uint8Array(buf.length)
  for (let i = 0; i < buf.length; i++) bytes[i] = buf[i]
  return bytes
}

async function importAesKey(raw: ArrayBuffer) {
  return wc.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

type Key = Awaited<ReturnType<typeof importAesKey>>

export async function keyFromSecret(secret: string): Promise<Key> {
  const raw = await wc.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  return importAesKey(raw)
}

export async function encryptJson(key: Key, obj: unknown): Promise<Envelope> {
  const iv = wc.getRandomValues(new Uint8Array(12))
  const plaintext = new TextEncoder().encode(JSON.stringify(obj))
  const ct = await wc.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext)
  return { v: 1, iv: bufToB64(iv.buffer), data: bufToB64(ct) }
}

export async function decryptJson<T = unknown>(key: Key, env: Envelope): Promise<T> {
  const iv = b64ToBuf(env.iv)
  const ct = b64ToBuf(env.data)
  const pt = await wc.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)
  return JSON.parse(new TextDecoder().decode(pt)) as T
}

export function isEnvelope(x: unknown): x is Envelope {
  const e = x as Envelope
  return !!e && e.v === 1 && typeof e.iv === 'string' && typeof e.data === 'string'
}
