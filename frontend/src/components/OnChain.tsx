import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { useI18n } from '../lib/i18n'
import {
  OG_STATIC,
  fetchOg,
  addressUrl,
  txUrl,
  shortHash,
  type OgInfo,
} from '../lib/og'

const reveal = (i: number) => ({
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.5, delay: i * 0.15, ease: [0.22, 1, 0.36, 1] as const },
})

export default function OnChain() {
  const { t } = useI18n()
  const [og, setOg] = useState<OgInfo>(OG_STATIC)

  useEffect(() => {
    let alive = true
    fetchOg()
      .then((d) => alive && setOg(d))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  const ex = og.network.explorer
  const host = (u: string) => u.replace(/^https?:\/\//, '')

  const layers = [
    {
      title: t('ogBrain'),
      sub: '0G Compute',
      fields: [
        { label: t('ogModel'), value: og.compute.model, dot: og.compute.ready },
        { label: t('ogProvider'), value: shortHash(og.compute.provider), href: addressUrl(ex, og.compute.provider) },
        { label: t('ogLedgerTx'), value: shortHash(og.compute.ledgerTx), href: txUrl(ex, og.compute.ledgerTx) },
      ],
    },
    {
      title: t('ogData'),
      sub: '0G Storage',
      fields: [
        { label: t('ogIndexer'), value: host(og.storageIndexer) },
        { label: t('ogExplorer'), value: host(og.network.storageExplorer), href: og.network.storageExplorer },
      ],
    },
    {
      title: t('ogOwnership'),
      sub: '0G Chain',
      fields: [
        { label: t('ogContract'), value: shortHash(og.contract), href: addressUrl(ex, og.contract), copy: og.contract },
        { label: t('ogMethods'), value: 'commit · commitFor' },
      ],
    },
  ]

  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-xs uppercase tracking-[0.25em] text-brass-soft">{t('ogKicker')}</p>
        <span className="flex items-center gap-2 text-xs text-muted">
          <span
            className={`h-2 w-2 rounded-full ${og.compute.ready ? 'animate-pulse-soft bg-sage' : 'bg-muted'}`}
          />
          {`${t('ogChain')} ${og.network.chainId}`}
        </span>
      </div>
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-bone-dim">{t('ogVerify')}</p>

      <div className="relative mt-14">
        <motion.div
          className="flow-line pointer-events-none absolute left-[16%] right-[16%] top-3 hidden h-px origin-left lg:block"
          initial={{ scaleX: 0, opacity: 0 }}
          whileInView={{ scaleX: 1, opacity: 1 }}
          viewport={{ once: true, margin: '-60px' }}
          transition={{ duration: 0.9, ease: 'easeInOut' }}
        />
        {[1, 2].map((k) => (
          <motion.span
            key={k}
            className="absolute top-3 hidden -translate-x-1/2 -translate-y-1/2 lg:block"
            style={{ left: `${(k / 3) * 100}%` }}
            initial={{ opacity: 0, x: -6 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.3, delay: 0.5 + k * 0.18 }}
          >
            <span className="block h-0 w-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-sage/50" />
          </motion.span>
        ))}

        <div className="grid gap-x-12 gap-y-12 lg:grid-cols-3">
          {layers.map((l, i) => (
            <motion.div key={l.sub} {...reveal(i)} className="flex flex-col items-center text-center lg:items-start lg:text-left">
              <span className="relative flex h-6 w-6 items-center justify-center">
                <span className="animate-halo absolute inset-0 rounded-full ring-1 ring-sage" />
                <span className="h-2.5 w-2.5 rounded-full bg-sage shadow-[0_0_14px] shadow-sage/70" />
              </span>
              <h3 className="mt-4 text-sm text-bone">{l.title}</h3>
              <p className="text-[11px] uppercase tracking-wider text-muted">{l.sub}</p>
              <dl className="mt-5 w-full space-y-2.5 text-sm">
                {l.fields.map((f) => (
                  <Field key={f.label} {...f} />
                ))}
              </dl>
            </motion.div>
          ))}
        </div>
      </div>

      <motion.div
        {...reveal(3)}
        className="mt-8 flex flex-wrap items-center gap-x-8 gap-y-2 text-xs text-muted"
      >
        <span className="flex items-center gap-1.5">
          {t('ogOperator')}
          <a
            href={addressUrl(ex, og.operator)}
            target="_blank"
            rel="noreferrer"
            className="font-mono text-sage transition hover:underline"
          >
            {shortHash(og.operator)}
          </a>
        </span>
        {og.operatorBalance && (
          <span>
            <span className="tabular text-bone-dim">{Number(og.operatorBalance).toFixed(3)}</span> 0G
          </span>
        )}
        {og.totalCommits != null && (
          <span>
            <span className="tabular text-bone-dim">{og.totalCommits}</span> {t('ogCommits')}
          </span>
        )}
      </motion.div>

      <motion.p {...reveal(4)} className="mt-6 flex items-center gap-2 text-sm text-sage">
        <span className="h-1.5 w-1.5 rounded-full bg-sage" />
        {t('ogMainnet')}
      </motion.p>
    </div>
  )
}

function Field({
  label,
  value,
  href,
  dot,
  copy,
}: {
  label: string
  value: string
  href?: string
  dot?: boolean
  copy?: string
}) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)

  function doCopy() {
    if (!copy) return
    navigator.clipboard?.writeText(copy).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1400)
    })
  }

  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="flex min-w-0 items-center gap-2 text-xs">
        {dot !== undefined && (
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dot ? 'bg-sage' : 'bg-muted'}`} />
        )}
        {href ? (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="truncate font-mono text-sage transition hover:underline"
          >
            {value}
          </a>
        ) : (
          <span className="truncate font-mono text-bone-dim">{value}</span>
        )}
        {copy && (
          <button onClick={doCopy} className="shrink-0 text-[10px] uppercase tracking-wider text-muted transition hover:text-bone-dim">
            {copied ? t('ogCopied') : t('ogCopy')}
          </button>
        )}
      </dd>
    </div>
  )
}
