import { useState } from 'react'
import { motion } from 'motion/react'
import Overview from './Overview'
import History from './History'
import Transactions from './Transactions'
import SpendByCategory from './SpendByCategory'
import Budgets from './Budgets'
import Advisor from './Advisor'
import DataPanel from './DataPanel'
import DomainNav from './DomainNav'
import DomainView from './DomainView'
import RecordLog from './RecordLog'
import Settings from './Settings'
import { PeriodProvider } from '../lib/period'
import { useI18n } from '../lib/i18n'
import { useSage } from '../lib/store'
import { FINANCE_ID, findDomain, entriesFor } from '../lib/domains'

function fade(i: number) {
  return {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.5, delay: i * 0.07, ease: [0.22, 1, 0.36, 1] as const },
  }
}

export default function Dashboard({
  address,
  onHome,
  onDisconnect,
}: {
  address: string | null
  onHome: () => void
  onDisconnect: () => void
}) {
  const { t } = useI18n()
  const { state } = useSage()
  const [domainId, setDomainId] = useState(FINANCE_ID)
  const [view, setView] = useState<'dashboard' | 'settings'>('dashboard')
  const domain = findDomain(domainId)
  const isFinance = domainId === FINANCE_ID
  const financeNotes = entriesFor(state.entries, FINANCE_ID)
  const financeAccent = findDomain(FINANCE_ID).accent

  const tabClass = (active: boolean) =>
    active
      ? 'rounded-full bg-white px-4 py-2 text-xs font-medium text-bg transition'
      : 'rounded-full border border-line px-4 py-2 text-xs text-bone-dim transition hover:bg-surface-2'

  return (
    <main className="mx-auto max-w-5xl px-5 pb-24 pt-6 sm:px-8 sm:pt-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={onHome}
          className="rounded-full bg-white px-3.5 py-2 text-xs font-medium text-bg transition hover:bg-white/90"
        >
          {t('navHome')}
        </button>
        <div className="flex gap-2">
          <button onClick={() => setView('dashboard')} className={tabClass(view === 'dashboard')}>
            {t('dashboard')}
          </button>
          <button onClick={() => setView('settings')} className={tabClass(view === 'settings')}>
            {t('settings')}
          </button>
        </div>
      </div>

      {view === 'settings' ? (
        address && (
          <motion.div {...fade(0)}>
            <Settings address={address} onDeleted={onDisconnect} />
          </motion.div>
        )
      ) : (
        <>
      <DomainNav selected={domainId} onSelect={setDomainId} />

      <PeriodProvider>
        <div className="mt-8">
          {isFinance ? (
            <>
              <motion.div {...fade(0)}>
                <Overview />
              </motion.div>
              <motion.div {...fade(1)} className="mt-10">
                <History />
              </motion.div>
              <div className="mt-12 grid grid-cols-1 gap-x-12 gap-y-12 lg:grid-cols-[1.6fr_1fr]">
                <div className="space-y-12">
                  <motion.div {...fade(2)}>
                    <Transactions />
                  </motion.div>
                  <motion.div {...fade(3)}>
                    <SpendByCategory />
                  </motion.div>
                </div>
                <div className="space-y-12">
                  <motion.div {...fade(2)}>
                    <Budgets />
                  </motion.div>
                </div>
              </div>
              {financeNotes.length > 0 && (
                <motion.div {...fade(4)} className="mt-12">
                  <h3 className="text-xs uppercase tracking-[0.22em] text-bone-dim">
                    <span style={{ color: financeAccent }}>//</span> Savings and notes
                  </h3>
                  <div className="mt-5">
                    <RecordLog entries={financeNotes} accent={financeAccent} />
                  </div>
                </motion.div>
              )}
            </>
          ) : (
            <motion.div key={domainId} {...fade(0)}>
              <DomainView domain={domain} />
            </motion.div>
          )}
        </div>

        <motion.div {...fade(2)} className="mt-14">
          <Advisor address={address} domain={domain} />
        </motion.div>

        <motion.div {...fade(3)} className="mt-14 lg:max-w-md">
          <DataPanel address={address} onDisconnect={onDisconnect} />
        </motion.div>
      </PeriodProvider>
        </>
      )}
    </main>
  )
}
