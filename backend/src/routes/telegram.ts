import { Router } from 'express'
import { ethers } from 'ethers'
import { consumeLink, createWebLinkToken } from '../telegram'
import { deleteSessionsByAddress, hasSessionForAddress } from '../services/sessionstore'
import { UNLOCK_MESSAGE } from '../config'

export const telegramRouter = Router()

function verifiedAddress(address: unknown, signature: unknown): string | null {
  if (!address || !signature) return null
  try {
    const recovered = ethers.verifyMessage(UNLOCK_MESSAGE, String(signature))
    return recovered.toLowerCase() === String(address).toLowerCase() ? recovered : null
  } catch {
    return null
  }
}

telegramRouter.post('/telegram/status', async (req, res) => {
  const { address, signature } = req.body ?? {}
  const recovered = verifiedAddress(address, signature)
  if (!recovered) return res.status(403).json({ error: 'Signature does not match the wallet.' })
  try {
    const linked = await hasSessionForAddress(recovered)
    res.json({ linked })
  } catch (e) {
    console.error('telegram status error:', e)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  }
})

telegramRouter.post('/telegram/weblink', async (req, res) => {
  const { address, signature } = req.body ?? {}
  if (!address || !signature) {
    return res.status(400).json({ error: 'address and signature are required' })
  }
  let recovered: string
  try {
    recovered = ethers.verifyMessage(UNLOCK_MESSAGE, String(signature))
  } catch {
    return res.status(400).json({ error: 'Invalid signature.' })
  }
  if (recovered.toLowerCase() !== String(address).toLowerCase()) {
    return res.status(403).json({ error: 'Signature does not match the wallet.' })
  }
  const token = createWebLinkToken(recovered, String(signature))
  res.json({ token })
})

telegramRouter.post('/telegram/unlink', async (req, res) => {
  const { address, signature } = req.body ?? {}
  if (!address || !signature) {
    return res.status(400).json({ error: 'address and signature are required' })
  }
  let recovered: string
  try {
    recovered = ethers.verifyMessage(UNLOCK_MESSAGE, String(signature))
  } catch {
    return res.status(400).json({ error: 'Invalid signature.' })
  }
  if (recovered.toLowerCase() !== String(address).toLowerCase()) {
    return res.status(403).json({ error: 'Signature does not match the wallet.' })
  }
  try {
    const removed = await deleteSessionsByAddress(recovered)
    res.json({ ok: true, removed })
  } catch (e) {
    console.error('telegram unlink error:', e)
    res.status(500).json({ error: 'Couldn’t unlink Telegram. Please try again.' })
  }
})

telegramRouter.post('/telegram/link', async (req, res) => {
  const { token, address, signature } = req.body ?? {}
  if (!token || !address || !signature) {
    return res.status(400).json({ error: 'token, address and signature are required' })
  }
  try {
    const ok = await consumeLink(String(token), String(address), String(signature))
    if (!ok) return res.status(400).json({ error: 'This link has expired. Please request a new one.' })
    res.json({ ok: true })
  } catch (e) {
    console.error('telegram link error:', e)
    res.status(500).json({ error: 'Couldn’t link your account. Please try again.' })
  }
})
