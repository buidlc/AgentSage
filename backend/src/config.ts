import dotenv from 'dotenv'

dotenv.config({ path: '.env.local' })
dotenv.config()

export const NETWORK = {
  name: '0G Galileo Testnet',
  chainId: 16602,
  rpc: process.env.RPC_URL ?? 'https://evmrpc-testnet.0g.ai',
  explorer: 'https://chainscan-galileo.0g.ai',
  storageIndexer:
    process.env.STORAGE_INDEXER ?? 'https://indexer-storage-testnet-turbo.0g.ai',
}

export const PRIVATE_KEY = process.env.PRIVATE_KEY ?? ''
export const LEDGER_VAULT = process.env.LEDGER_VAULT ?? process.env.MEMORY_REGISTRY ?? ''
export const PORT = Number(process.env.PORT ?? 5000)

export const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? ''
export const APP_URL = process.env.APP_URL ?? ''

export const DATABASE_URL = process.env.DATABASE_URL ?? ''
export const SESSION_SECRET = process.env.SESSION_SECRET || PRIVATE_KEY

export const UNLOCK_MESSAGE = 'Agent Sage: unlock and own my data.'
