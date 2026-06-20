import express from 'express'
import cors from 'cors'
import { ethers } from 'ethers'
import { NETWORK, PORT, PRIVATE_KEY, LEDGER_VAULT, APP_URL } from './config'
import { chatRouter } from './routes/chat'
import { advisorRouter } from './routes/advisor'
import { recordsRouter } from './routes/records'
import { telegramRouter } from './routes/telegram'
import { advisorReady } from './services/brain'
import { computeInfo, computeBalance } from './services/compute'
import { vaultTotals } from './services/chain'
import { ARTIFACTS } from './artifacts'
import { startBot } from './telegram'

function allowedOrigins(): string[] {
  const out = new Set<string>()
  const add = (v?: string) => {
    if (!v) return
    try {
      out.add(new URL(v).origin)
    } catch {}
  }
  add(APP_URL)
  for (const o of (process.env.CORS_ORIGINS ?? '').split(',')) add(o.trim())
  return [...out]
}

const PROD_ORIGINS = allowedOrigins()
const RESTRICT_CORS = PROD_ORIGINS.length > 0
const CORS_ALLOW = new Set(PROD_ORIGINS)

const app = express()
app.set('trust proxy', 1)
app.use(
  cors(
    RESTRICT_CORS
      ? {
          origin(origin, cb) {
            if (!origin) return cb(null, true)
            cb(null, CORS_ALLOW.has(origin))
          },
        }
      : undefined,
  ),
)
if (!RESTRICT_CORS) {
  console.warn('CORS is open. Set APP_URL or CORS_ORIGINS to restrict it to your frontend.')
}
app.use(express.json({ limit: '1mb' }))

app.get('/', (_req, res) => {
  res.json({ name: 'Agent Sage API', status: 'ok', docs: '/api/health' })
})

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, network: NETWORK.name, chainId: NETWORK.chainId, advisor: advisorReady() })
})

app.get('/api/status', async (_req, res) => {
  try {
    const provider = new ethers.JsonRpcProvider(NETWORK.rpc)
    const wallet = new ethers.Wallet(PRIVATE_KEY, provider)
    const [balance, computeFunds] = await Promise.all([
      provider.getBalance(wallet.address),
      computeBalance(),
    ])
    res.json({
      network: NETWORK.name,
      explorer: NETWORK.explorer,
      wallet: wallet.address,
      balance: ethers.formatEther(balance),
      vault: LEDGER_VAULT || null,
      compute: computeInfo(),
      computeBalance: computeFunds,
    })
  } catch (e) {
    console.error('status error:', e)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  }
})

app.get('/api/og', async (_req, res) => {
  const provider = new ethers.JsonRpcProvider(NETWORK.rpc)
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider)
  const compute = computeInfo()

  let operatorBalance: string | null = null
  let totalCommits: number | null = null
  try {
    operatorBalance = ethers.formatEther(await provider.getBalance(wallet.address))
  } catch {}
  try {
    totalCommits = await vaultTotals()
  } catch {}

  res.json({
    network: {
      name: NETWORK.name,
      chainId: NETWORK.chainId,
      explorer: NETWORK.explorer,
      storageExplorer: ARTIFACTS.storageExplorer,
    },
    contract: LEDGER_VAULT || null,
    operator: wallet.address,
    operatorBalance,
    totalCommits,
    storageIndexer: NETWORK.storageIndexer,
    compute: {
      ready: compute.ready,
      provider: compute.providerAddress ?? ARTIFACTS.compute.provider,
      model: compute.model ?? ARTIFACTS.compute.model,
      endpoint: compute.endpoint,
      ledgerTx: ARTIFACTS.compute.ledgerTx,
    },
  })
})

app.use('/api', advisorRouter)
app.use('/api', chatRouter)
app.use('/api', recordsRouter)
app.use('/api', telegramRouter)

app.listen(PORT, () => {
  console.log(`backend listening on port ${PORT}`)
  startBot().catch((e) => console.error('telegram bot failed to start', e))
})
