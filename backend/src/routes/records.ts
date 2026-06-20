import { Router } from 'express'
import { ethers } from 'ethers'
import { uploadJson, downloadJson } from '../services/storage'
import {
  commitFor,
  getRecord,
  recordStats,
  recordHistory,
  deriveAddress,
  vaultConfigured,
  vaultAddress,
} from '../services/chain'
import { NETWORK } from '../config'
import { rateLimiter } from '../ratelimit'

export const recordsRouter = Router()

const allowWrite = rateLimiter(20, 60_000)

const OPERATOR_RELAY_BLOCKED =
  'Connected wallets save by signing the commit with their own wallet. The relay is for guest sessions only.'

const storageUrl = (rootHash: string) => `https://storagescan-galileo.0g.ai/tx/${rootHash}`
const txUrl = (hash: string) => `${NETWORK.explorer}/tx/${hash}`

recordsRouter.post('/records', async (req, res) => {
  try {
    const { key, state } = req.body ?? {}
    if (!key || typeof state === 'undefined') {
      return res.status(400).json({ error: 'key and state are required' })
    }
    if (ethers.isAddress(String(key))) {
      return res.status(403).json({ error: OPERATOR_RELAY_BLOCKED })
    }
    if (!allowWrite(req.ip ?? 'unknown')) {
      return res.status(429).json({ error: 'You’re saving very fast. Please wait a moment.' })
    }
    if (!vaultConfigured()) {
      return res.status(503).json({ error: 'Something went wrong. Please try again.' })
    }

    const address = deriveAddress(String(key))
    const rootHash = await uploadJson(state)
    const txHash = await commitFor(address, rootHash)
    const stats = await recordStats(address)

    res.json({
      address,
      rootHash,
      storageUrl: storageUrl(rootHash),
      txHash,
      txUrl: txUrl(txHash),
      vault: vaultAddress(),
      ...stats,
    })
  } catch (e) {
    console.error('records save error:', e)
    res.status(500).json({ error: 'Couldn’t save your data. Please try again.' })
  }
})

recordsRouter.get('/records/:key', async (req, res) => {
  try {
    if (!vaultConfigured()) {
      return res.status(503).json({ error: 'Something went wrong. Please try again.' })
    }
    const address = deriveAddress(String(req.params.key))
    const rootHash = await getRecord(address)
    const stats = await recordStats(address)

    if (!rootHash) {
      return res.json({ address, rootHash: null, state: null, ...stats })
    }

    const state = await downloadJson(rootHash)
    res.json({
      address,
      rootHash,
      storageUrl: storageUrl(rootHash),
      state,
      vault: vaultAddress(),
      ...stats,
    })
  } catch (e) {
    console.error('records load error:', e)
    res.status(500).json({ error: 'Couldn’t load your data. Please try again.' })
  }
})

recordsRouter.post('/records/upload', async (req, res) => {
  try {
    const { key, state } = req.body ?? {}
    if (!key || typeof state === 'undefined') {
      return res.status(400).json({ error: 'key and state are required' })
    }
    if (!allowWrite(req.ip ?? 'unknown')) {
      return res.status(429).json({ error: 'You’re saving very fast. Please wait a moment.' })
    }
    const address = deriveAddress(String(key))
    const rootHash = await uploadJson(state)
    res.json({ address, rootHash, storageUrl: storageUrl(rootHash) })
  } catch (e) {
    console.error('records upload error:', e)
    res.status(500).json({ error: 'Couldn’t save your data. Please try again.' })
  }
})

recordsRouter.get('/records/:key/history', async (req, res) => {
  try {
    if (!vaultConfigured()) {
      return res.status(503).json({ error: 'Something went wrong. Please try again.' })
    }
    const address = deriveAddress(String(req.params.key))
    const history = await recordHistory(address)
    res.json({ address, history })
  } catch (e) {
    console.error('records history error:', e)
    res.json({ address: deriveAddress(String(req.params.key)), history: [] })
  }
})

recordsRouter.get('/records/blob/:rootHash', async (req, res) => {
  try {
    const rootHash = String(req.params.rootHash)
    const state = await downloadJson(rootHash)
    res.json({ rootHash, state })
  } catch (e) {
    console.error('records blob error:', e)
    res.status(500).json({ error: 'Couldn’t load that version. Please try again.' })
  }
})

recordsRouter.get('/records/:key/stats', async (req, res) => {
  try {
    if (!vaultConfigured()) {
      return res.status(503).json({ error: 'Something went wrong. Please try again.' })
    }
    const address = deriveAddress(String(req.params.key))
    const [rootHash, stats] = await Promise.all([getRecord(address), recordStats(address)])
    res.json({ address, rootHash: rootHash || null, vault: vaultAddress(), ...stats })
  } catch (e) {
    console.error('records stats error:', e)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  }
})
