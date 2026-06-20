import { Router } from 'express'
import { streamAdvice, streamAsk, cleanText, type AdvisorTurn } from '../services/brain'
import { ComputeBusyError } from '../services/compute'
import { rateLimiter } from '../ratelimit'

export const advisorRouter = Router()

const allow = rateLimiter(60, 60_000)

function friendlyMessage(e: unknown): string {
  if (e instanceof ComputeBusyError) {
    return 'Sage is a bit busy right now. Please try again.'
  }
  return 'Something went wrong. Please try again.'
}

function openStream(res: import('express').Response) {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()
}

advisorRouter.post('/advisor', async (req, res) => {
  const { message, history, snapshot } = req.body ?? {}
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'message is required' })
  }
  if (!allow(req.ip ?? 'unknown')) {
    openStream(res)
    res.write('Sage is a bit busy right now. Please try again.')
    return res.end()
  }

  openStream(res)
  const turns: AdvisorTurn[] = Array.isArray(history) ? history : []
  let wrote = false

  try {
    for await (const chunk of streamAdvice(snapshot ?? {}, turns, message)) {
      wrote = true
      res.write(chunk)
    }
    if (!wrote) res.write('Sage had nothing to add there. Please try again.')
    res.end()
  } catch (e) {
    console.error('advisor error:', e)
    if (!wrote) res.write(friendlyMessage(e))
    res.end()
  }
})

advisorRouter.post('/tidy', async (req, res) => {
  const { text, language } = req.body ?? {}
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'text is required' })
  }
  if (!allow(req.ip ?? 'unknown')) {
    return res.json({ text })
  }
  try {
    const cleaned = await cleanText(text, typeof language === 'string' ? language : undefined)
    res.json({ text: cleaned })
  } catch (e) {
    console.error('tidy error:', e)
    res.json({ text })
  }
})

advisorRouter.post('/ask', async (req, res) => {
  const { message, history, language } = req.body ?? {}
  if (!message || typeof message !== 'string') {
    return res.status(400).json({ error: 'message is required' })
  }
  if (!allow(req.ip ?? 'unknown')) {
    openStream(res)
    res.write('Sage is a bit busy right now. Please try again.')
    return res.end()
  }

  openStream(res)
  const turns: AdvisorTurn[] = Array.isArray(history) ? history : []
  let wrote = false

  try {
    for await (const chunk of streamAsk(turns, message, language)) {
      wrote = true
      res.write(chunk)
    }
    if (!wrote) res.write('Sage had nothing to add there. Please try again.')
    res.end()
  } catch (e) {
    console.error('ask error:', e)
    if (!wrote) res.write(friendlyMessage(e))
    res.end()
  }
})
