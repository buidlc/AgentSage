import fs from 'fs'
import path from 'path'
import { DATABASE_URL, SESSION_SECRET } from '../config'
import { keyFromSecret, encryptJson, decryptJson, type Envelope } from './datacrypto'

export interface Session {
  address: string
  privateKey?: string
  signature?: string
  exp: number
}

type Secret = { privateKey?: string; signature?: string }

const cache = new Map<number, Session>()
const FILE = path.join(process.env.DATA_DIR || process.cwd(), '.sessions.json')

let pool: any = null
let ready = false
let encKeys: Awaited<ReturnType<typeof keyFromSecret>>[] | null = null

async function getKeys() {
  if (encKeys) return encKeys
  const secrets: string[] = []
  const add = (s?: string) => {
    const v = (s ?? '').trim()
    if (v && !secrets.includes(v)) secrets.push(v)
  }
  add(SESSION_SECRET || 'agent-sage-local-dev')
  add(process.env.PRIVATE_KEY)
  for (const s of (process.env.PREVIOUS_SESSION_SECRETS ?? '').split(',')) add(s)
  add('agent-sage-local-dev')
  encKeys = await Promise.all(secrets.map((s) => keyFromSecret(s)))
  return encKeys
}

async function decryptSecret(raw: string): Promise<{ value: Secret; stale: boolean } | null> {
  let env: Envelope
  try {
    env = JSON.parse(raw) as Envelope
  } catch {
    return null
  }
  const keys = await getKeys()
  for (let i = 0; i < keys.length; i++) {
    try {
      return { value: await decryptJson<Secret>(keys[i], env), stale: i > 0 }
    } catch {}
  }
  return null
}

export function getSession(chatId: number): Session | undefined {
  return cache.get(chatId)
}

export async function setSession(chatId: number, s: Session): Promise<void> {
  cache.set(chatId, s)
  await persist(chatId, s)
}

export async function deleteSession(chatId: number): Promise<void> {
  cache.delete(chatId)
  if (pool) {
    try {
      await pool.query('DELETE FROM tg_sessions WHERE chat_id = $1', [chatId])
    } catch (e) {
      console.error('deleteSession (db) failed', e)
    }
    return
  }
  saveFile()
}

export async function hasSessionForAddress(address: string): Promise<boolean> {
  const addr = address.toLowerCase()
  if (pool) {
    try {
      const { rows } = await pool.query(
        'SELECT 1 FROM tg_sessions WHERE lower(address) = $1 LIMIT 1',
        [addr],
      )
      return rows.length > 0
    } catch (e) {
      console.error('hasSessionForAddress (db) failed', e)
    }
  }
  for (const s of cache.values()) if (s.address.toLowerCase() === addr) return true
  return false
}

export async function deleteSessionsByAddress(address: string): Promise<number> {
  const addr = address.toLowerCase()
  let removed = 0
  for (const [chatId, s] of cache) {
    if (s.address.toLowerCase() === addr) {
      cache.delete(chatId)
      removed++
    }
  }
  if (pool) {
    try {
      await pool.query('DELETE FROM tg_sessions WHERE lower(address) = $1', [addr])
    } catch (e) {
      console.error('deleteSessionsByAddress (db) failed', e)
    }
  } else if (removed) {
    saveFile()
  }
  return removed
}

export async function initSessionStore(): Promise<void> {
  if (ready) return
  if (DATABASE_URL) {
    // @ts-ignore pg types are dev-only
    const pg: any = await import('pg')
    const ssl =
      process.env.DATABASE_SSL === 'true' || /sslmode=require/.test(DATABASE_URL)
        ? { rejectUnauthorized: false }
        : undefined
    pool = new pg.Pool({ connectionString: DATABASE_URL, ssl })
    await pool.query(`
      CREATE TABLE IF NOT EXISTS tg_sessions (
        chat_id    BIGINT PRIMARY KEY,
        address    TEXT NOT NULL,
        secret     TEXT NOT NULL,
        exp        BIGINT NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT now()
      )
    `)
    if (!process.env.SESSION_SECRET) {
      console.warn(
        'SESSION_SECRET is not set: stored wallet keys are encrypted with the operator PRIVATE_KEY. Set a dedicated SESSION_SECRET so a leak of one key does not expose both.',
      )
    }
    console.log('telegram sessions: persisting to Postgres')
  } else {
    console.log(
      'telegram sessions: local file only (set DATABASE_URL to keep wallets across deploys)',
    )
  }
  await load()
  ready = true
}

async function persist(chatId: number, s: Session): Promise<void> {
  if (pool) {
    try {
      const keys = await getKeys()
      const env = await encryptJson(keys[0], {
        privateKey: s.privateKey,
        signature: s.signature,
      } as Secret)
      await pool.query(
        `INSERT INTO tg_sessions (chat_id, address, secret, exp, updated_at)
         VALUES ($1, $2, $3, $4, now())
         ON CONFLICT (chat_id) DO UPDATE
           SET address = EXCLUDED.address,
               secret = EXCLUDED.secret,
               exp = EXCLUDED.exp,
               updated_at = now()`,
        [chatId, s.address, JSON.stringify(env), s.exp],
      )
    } catch (e) {
      console.error('persistSession (db) failed', e)
    }
    return
  }
  saveFile()
}

async function load(): Promise<void> {
  if (pool) {
    try {
      const { rows } = await pool.query('SELECT chat_id, address, secret, exp FROM tg_sessions')
      const migrate: number[] = []
      for (const r of rows) {
        const dec = await decryptSecret(r.secret)
        if (!dec) {
          console.error('session decrypt failed for chat', r.chat_id, '(no known key matched)')
          continue
        }
        cache.set(Number(r.chat_id), { address: r.address, exp: Number(r.exp), ...dec.value })
        if (dec.stale) migrate.push(Number(r.chat_id))
      }
      console.log(`telegram sessions: loaded ${cache.size} from Postgres`)
      for (const chatId of migrate) {
        const s = cache.get(chatId)
        if (s) await persist(chatId, s)
      }
      if (migrate.length)
        console.log(`telegram sessions: migrated ${migrate.length} session(s) to the current secret`)
    } catch (e) {
      console.error('loadSessions (db) failed', e)
    }
    return
  }
  try {
    if (!fs.existsSync(FILE)) return
    const obj = JSON.parse(fs.readFileSync(FILE, 'utf8')) as Record<string, Session>
    for (const [k, v] of Object.entries(obj)) cache.set(Number(k), v)
  } catch (e) {
    console.error('loadSessions (file) failed', e)
  }
}

function saveFile() {
  try {
    const obj: Record<string, Session> = {}
    for (const [k, v] of cache) obj[k] = v
    fs.writeFileSync(FILE, JSON.stringify(obj))
  } catch {}
}
