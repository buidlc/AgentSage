import { useState } from 'react'
import { useWallet, signMessage } from '../lib/wallet'
import { UNLOCK_MESSAGE } from '../lib/datakey'
import { friendlyError } from '../lib/text'
import { API_BASE } from '../lib/api'

type Status = 'idle' | 'linking' | 'done' | 'error'

export default function TelegramLink({ token }: { token: string }) {
  const wallet = useWallet()
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')

  async function link() {
    setStatus('linking')
    setError('')
    try {
      if (!wallet.address) {
        await wallet.connect()
        return
      }
      const signature = await signMessage(UNLOCK_MESSAGE)
      const res = await fetch(`${API_BASE}/api/telegram/link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, address: wallet.address, signature }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || 'Couldn’t link your account. Please try again.')
      }
      setStatus('done')
    } catch (e) {
      setError(friendlyError(e, 'Couldn’t link your account. Please try again.'))
      setStatus('error')
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <span className="font-display text-2xl text-bone">Agent Sage</span>
      <p className="mt-3 text-xs uppercase tracking-[0.25em] text-brass-soft">Link Telegram</p>

      {status === 'done' ? (
        <>
          <h1 className="mt-6 text-xl text-bone">Wallet linked.</h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-bone-dim">
            Return to Telegram and chat with Sage. Your data stays encrypted and you stay linked until you disconnect.
          </p>
        </>
      ) : (
        <>
          <h1 className="mt-6 max-w-sm text-xl leading-snug text-bone">
            Connect your wallet and sign once to unlock your data in the bot.
          </h1>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
            The signature lets the bot read and manage the same encrypted records as the web app.
          </p>
          <button
            onClick={link}
            disabled={status === 'linking' || wallet.connecting}
            className="mt-8 rounded-full bg-white px-7 py-3 text-sm font-medium text-bg transition enabled:hover:bg-white/90 disabled:opacity-50"
          >
            {wallet.connecting
              ? 'Connecting'
              : status === 'linking'
                ? 'Sign in your wallet'
                : wallet.address
                  ? 'Sign to link'
                  : wallet.hasWallet
                    ? 'Connect Wallet'
                    : 'Get a Wallet'}
          </button>
          {error && <p className="mt-4 max-w-sm text-xs text-clay">{error}</p>}
        </>
      )}
    </div>
  )
}
