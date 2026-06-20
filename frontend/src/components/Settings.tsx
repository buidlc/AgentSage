import { useCallback, useEffect, useState } from 'react'
import { useSage } from '../lib/store'
import { commitWithWallet } from '../lib/wallet'
import { getDataKey, getUnlockSignature, getCachedUnlockSignature, clearDataKey } from '../lib/datakey'
import { encryptJson } from '../lib/crypto'
import { uploadRecords, unlinkTelegram, createTelegramLink, telegramStatus } from '../lib/api'
import { emptyState } from '../lib/finance'
import { friendlyError } from '../lib/text'

const TELEGRAM_URL = 'https://t.me/sageogbot'

export default function Settings({
  address,
  onDeleted,
}: {
  address: string
  onDeleted: () => void
}) {
  const { importState } = useSage()
  const [linking, setLinking] = useState(false)
  const [linkErr, setLinkErr] = useState<string | null>(null)
  const [linked, setLinked] = useState<boolean | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refreshStatus = useCallback(async () => {
    const sig = getCachedUnlockSignature(address)
    if (!sig) return
    setLinked(await telegramStatus(address, sig))
  }, [address])

  useEffect(() => {
    refreshStatus()
    const onFocus = () => refreshStatus()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refreshStatus])

  async function linkTelegram() {
    setLinking(true)
    setLinkErr(null)
    try {
      const signature = await getUnlockSignature(address)
      const token = await createTelegramLink(address, signature)
      window.open(`${TELEGRAM_URL}?start=${token}`, '_blank', 'noopener')
      setTimeout(() => {
        telegramStatus(address, signature).then(setLinked)
      }, 4000)
    } catch (e) {
      setLinkErr(friendlyError(e, 'Couldn’t start the Telegram link. Please try again.'))
    } finally {
      setLinking(false)
    }
  }

  async function disconnectTelegram() {
    setLinking(true)
    setLinkErr(null)
    try {
      const signature = await getUnlockSignature(address)
      await unlinkTelegram(address, signature)
      setLinked(false)
    } catch (e) {
      setLinkErr(friendlyError(e, 'Couldn’t disconnect Telegram. Please try again.'))
    } finally {
      setLinking(false)
    }
  }

  function wipeLocal() {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i)
        if (!k) continue
        if (k === `agent-sage-state-v4:${address}` || k.startsWith(`agent-sage-advisor:${address}:`)) {
          localStorage.removeItem(k)
        }
      }
    } catch {}
    clearDataKey(address)
  }

  async function doDelete() {
    setBusy(true)
    setError(null)
    try {
      const signature = await getUnlockSignature(address)
      const dataKey = await getDataKey(address)
      const payload = await encryptJson(dataKey, emptyState())
      const up = await uploadRecords(address, payload)
      await commitWithWallet(up.rootHash)
      await unlinkTelegram(address, signature)
      importState(emptyState())
      wipeLocal()
      onDeleted()
    } catch (e) {
      setError(friendlyError(e, 'Couldn’t delete your account. Please try again.'))
      setBusy(false)
    }
  }

  return (
    <div className="space-y-16">
      <section>
        <h2 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
          <span className="text-sage">//</span> Telegram
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-bone-dim">
          Use Sage in Telegram with this same wallet and the same data. Connect once and you can log
          and ask Sage in the bot, and it stays in sync with everything here.
        </p>

        {linked ? (
          <div className="mt-5">
            <p className="flex items-center gap-2 text-sm text-sage">
              <span className="h-1.5 w-1.5 rounded-full bg-sage" />
              Connected to Telegram
            </p>
            <button
              onClick={disconnectTelegram}
              disabled={linking}
              className="mt-3 text-sm text-clay transition hover:text-clay/80 disabled:opacity-50"
            >
              {linking ? 'Working…' : 'Disconnect from Telegram'}
            </button>
          </div>
        ) : (
          <button
            onClick={linkTelegram}
            disabled={linking}
            className="mt-5 rounded-full bg-white px-6 py-2.5 text-sm font-medium text-bg transition enabled:hover:bg-white/90 disabled:opacity-50"
          >
            {linking ? 'Opening Telegram…' : 'Connect Telegram'}
          </button>
        )}
        {linkErr && <p className="mt-3 text-xs text-clay">{linkErr}</p>}
      </section>

      <section>
        <h2 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
          <span className="text-clay">//</span> Delete account
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-bone-dim">
          This overwrites your record on 0G with an empty one, signed by your wallet, wipes this
          device, and unlinks Telegram. Past encrypted snapshots cannot be erased from a
          decentralized network, but they can never be loaded as your record again.
        </p>

        {!confirming ? (
          <button
            onClick={() => {
              setConfirming(true)
              setError(null)
              setText('')
            }}
            className="mt-5 text-sm text-clay transition hover:text-clay/80"
          >
            Delete my account and data
          </button>
        ) : (
          <div className="mt-5 max-w-sm">
            <label className="text-xs text-bone-dim">
              Type <span className="font-mono text-clay">DELETE</span> to confirm
            </label>
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoFocus
              spellCheck={false}
              className="mt-2 w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm text-bone outline-none transition focus:border-clay/50"
            />
            <div className="mt-3 flex gap-2">
              <button
                onClick={doDelete}
                disabled={busy || text !== 'DELETE'}
                className="rounded-xl bg-clay px-4 py-2 text-sm font-medium text-white transition enabled:hover:bg-clay/90 disabled:opacity-40"
              >
                {busy ? 'Deleting…' : 'Permanently delete'}
              </button>
              <button
                onClick={() => {
                  setConfirming(false)
                  setText('')
                }}
                disabled={busy}
                className="rounded-xl px-4 py-2 text-sm text-muted transition enabled:hover:text-bone disabled:opacity-40"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        {error && <p className="mt-3 text-xs text-clay">{error}</p>}
      </section>
    </div>
  )
}
