import { Router } from 'express'
import { converse, recall } from '../companion'

export const chatRouter = Router()

chatRouter.post('/chat', async (req, res) => {
  try {
    const { userId, message } = req.body ?? {}
    if (!userId || !message) {
      return res.status(400).json({ error: 'userId and message are required' })
    }
    res.json(await converse(String(userId), String(message)))
  } catch (e) {
    console.error('chat error:', e)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  }
})

chatRouter.get('/recall/:userId', async (req, res) => {
  try {
    res.json(await recall(String(req.params.userId)))
  } catch (e) {
    console.error('recall error:', e)
    res.status(500).json({ error: 'Something went wrong. Please try again.' })
  }
})
