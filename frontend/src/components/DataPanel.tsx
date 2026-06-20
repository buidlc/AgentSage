import { useState } from 'react'
import { useI18n } from '../lib/i18n'
import { shortAddress, commitWithWallet } from '../lib/wallet'
import { useSage } from '../lib/store'
import {
  saveRecords,
  loadRecords,
  uploadRecords,
  fetchRecordStats,
  fetchRecordHistory,
  loadRecordBlob,
  ownerKey,
  type RecordsResult,
  type CommitVersion,
} from '../lib/api'
import { OG_STATIC, txUrl, shortHash } from '../lib/og'
import { getDataKey } from '../lib/datakey'
import { encryptJson, decryptJson, isEnvelope } from '../lib/crypto'
import { friendlyError } from '../lib/text'
import type { SageState } from '../types'

const short = (s: string) => `${s.slice(0, 10)}…${s.slice(-6)}`

export default function DataPanel({
  address,
  onDisconnect,
}: {
  address: string | null
  onDisconnect?: () => void
}) {
  const { t } = useI18n()
  const { state, importState } = useSage()
  const [busy, setBusy] = useState<null | 'save' | 'load'>(null)
  const [result, setResult] = useState<RecordsResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [history, setHistory] = useState<CommitVersion[]>([])
  const [showHistory, setShowHistory] = useState(false)
  const [loadingHistory, setLoadingHistory] = useState(false)

  async function refreshHistory() {
    setLoadingHistory(true)
    try {
      setHistory(await fetchRecordHistory(ownerKey(address)))
    } finally {
      setLoadingHistory(false)
    }
  }

  async function toggleHistory() {
    const next = !showHistory
    setShowHistory(next)
    if (next) await refreshHistory()
  }

  async function loadVersion(v: CommitVersion) {
    setBusy('load')
    setError(null)
    try {
      let data: unknown = await loadRecordBlob(v.rootHash)
      if (isEnvelope(data)) {
        const dataKey = await getDataKey(address)
        data = await decryptJson(dataKey, data)
      }
      importState(data as SageState)
    } catch (e) {
      setError(friendlyError(e, 'Couldn’t load that version. Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  async function commit() {
    setBusy('save')
    setError(null)
    try {
      const dataKey = await getDataKey(address)
      const payload = await encryptJson(dataKey, state)
      if (address) {
        const up = await uploadRecords(address, payload)
        const txHash = await commitWithWallet(up.rootHash)
        const stats = await fetchRecordStats(address)
        setResult({
          address: up.address,
          rootHash: up.rootHash,
          storageUrl: up.storageUrl,
          txHash,
          txUrl: txUrl(OG_STATIC.network.explorer, txHash),
          vault: stats.vault,
          updateCount: stats.updateCount,
          totalUpdates: stats.totalUpdates,
        })
      } else {
        setResult(await saveRecords(ownerKey(null), payload))
      }
      if (showHistory) await refreshHistory()
    } catch (e) {
      setError(friendlyError(e, 'Couldn’t save your data. Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  async function load() {
    setBusy('load')
    setError(null)
    try {
      const r = await loadRecords(ownerKey(address))
      if (r.state) {
        let data: unknown = r.state
        if (isEnvelope(data)) {
          const dataKey = await getDataKey(address)
          data = await decryptJson(dataKey, data)
        }
        importState(data as SageState)
      }
      setResult(r)
    } catch (e) {
      setError(friendlyError(e, 'Couldn’t load your data. Please try again.'))
    } finally {
      setBusy(null)
    }
  }

  const committed = result?.rootHash ?? null

  return (
    <section>
      <h2 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
        <span className="text-brass">//</span> {t('ownedTitle')}
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-bone-dim">{t('ownedDesc')}</p>
      <p className="mt-2 text-xs leading-relaxed text-muted">{t('encryptedNote')}</p>

      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">{t('dataKey')}</dt>
          <dd className="text-xs text-bone-dim">{address ? shortAddress(address) : t('guest')}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">{t('storage0g')}</dt>
          <dd className="text-xs text-bone-dim">
            {committed ? (
              <a
                href={result?.storageUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-sage transition hover:underline"
              >
                {short(committed)}
              </a>
            ) : (
              t('notCommitted')
            )}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted">{t('chain0g')}</dt>
          <dd className="text-xs text-bone-dim">
            {result?.txHash ? (
              <a
                href={result.txUrl}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-sage transition hover:underline"
              >
                {short(result.txHash)}
              </a>
            ) : (
              '—'
            )}
          </dd>
        </div>
        {result && (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">{t('commits')}</dt>
            <dd className="text-xs tabular text-bone-dim">{result.updateCount}</dd>
          </div>
        )}
      </dl>

      {error && <p className="mt-3 text-xs text-clay">{error}</p>}

      <button
        onClick={commit}
        disabled={busy !== null}
        className="mt-4 w-full rounded-xl bg-white px-4 py-2.5 text-sm font-medium text-bg transition enabled:hover:bg-white/90 disabled:opacity-50"
      >
        {busy === 'save' ? t('committing') : t('commit')}
      </button>
      <button
        onClick={load}
        disabled={busy !== null}
        className="mt-3 w-full rounded-xl border border-line px-4 py-2.5 text-sm text-bone-dim transition enabled:hover:bg-surface-2 disabled:opacity-50"
      >
        {busy === 'load' ? t('loading0g') : t('loadFrom0g')}
      </button>

      <button
        onClick={toggleHistory}
        disabled={busy !== null || loadingHistory}
        className="mt-3 w-full rounded-xl px-4 py-2.5 text-sm text-muted transition hover:text-bone-dim disabled:opacity-50"
      >
        {showHistory ? t('hideVersions') : t('viewVersions')}
      </button>

      {showHistory && (
        <div className="mt-3">
          {loadingHistory ? (
            <p className="text-xs text-muted">{t('loadingVersions')}</p>
          ) : history.length === 0 ? (
            <p className="text-xs text-muted">{t('noVersions')}</p>
          ) : (
            <ul className="space-y-2">
              {history.map((v) => (
                <li
                  key={`${v.rootHash}-${v.index}`}
                  className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5"
                >
                  <span className="shrink-0 text-xs text-bone-dim">
                    {v.time
                      ? new Date(v.time).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: 'numeric',
                          minute: '2-digit',
                        })
                      : `${t('version')} ${v.index + 1}`}
                    {v.index === history[0].index ? ` ${t('latestTag')}` : ''}
                  </span>
                  <a
                    href={`${OG_STATIC.network.storageExplorer}/tx/${v.rootHash}`}
                    target="_blank"
                    rel="noreferrer"
                    className="min-w-0 flex-1 truncate font-mono text-xs text-sage transition hover:underline"
                  >
                    {shortHash(v.rootHash)}
                  </a>
                  <button
                    onClick={() => loadVersion(v)}
                    disabled={busy !== null}
                    className="shrink-0 rounded-lg border border-line px-3 py-1 text-xs text-bone-dim transition enabled:hover:text-bone disabled:opacity-50"
                  >
                    {t('loadLabel')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {onDisconnect && (
        <button
          onClick={onDisconnect}
          className="mt-3 w-full rounded-xl px-4 py-2.5 text-sm text-muted transition hover:text-bone-dim"
        >
          {t('disconnect')}
        </button>
      )}
    </section>
  )
}
