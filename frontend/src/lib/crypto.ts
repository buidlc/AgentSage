export interface Envelope {
  v: 1
  iv: string
  data: string
}

function bufToB64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

function b64ToBuf(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

async function importAesKey(raw: ArrayBuffer): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}

export async function keyFromSecret(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  return importAesKey(raw)
}

export async function encryptJson(key: CryptoKey, obj: unknown): Promise<Envelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plaintext = new TextEncoder().encode(JSON.stringify(obj))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext)
  return { v: 1, iv: bufToB64(iv.buffer), data: bufToB64(ct) }
}

export async function decryptJson<T = unknown>(key: CryptoKey, env: Envelope): Promise<T> {
  const iv = b64ToBuf(env.iv)
  const ct = b64ToBuf(env.data)
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct)
  return JSON.parse(new TextDecoder().decode(pt)) as T
}

export function isEnvelope(x: unknown): x is Envelope {
  const e = x as Envelope
  return !!e && e.v === 1 && typeof e.iv === 'string' && typeof e.data === 'string'
}
