import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { type Granularity, type Period, periodFor, shiftAnchor, ymd } from './finance'

interface PeriodContextValue {
  gran: Granularity
  setGran: (g: Granularity) => void
  period: Period
  prev: () => void
  next: () => void
  goTo: (anchor: Date) => void
  toNow: () => void
  canNext: boolean
}

const PeriodContext = createContext<PeriodContextValue | null>(null)

export function PeriodProvider({ children }: { children: ReactNode }) {
  const [gran, setGran] = useState<Granularity>('month')
  const [anchor, setAnchor] = useState<Date>(() => new Date())

  const period = useMemo(() => periodFor(gran, anchor), [gran, anchor])
  const canNext = period.end <= ymd(new Date())

  const value: PeriodContextValue = {
    gran,
    setGran,
    period,
    prev: () => setAnchor((a) => shiftAnchor(gran, a, -1)),
    next: () => setAnchor((a) => shiftAnchor(gran, a, 1)),
    goTo: (a) => setAnchor(a),
    toNow: () => setAnchor(new Date()),
    canNext,
  }

  return <PeriodContext.Provider value={value}>{children}</PeriodContext.Provider>
}

export function usePeriod() {
  const ctx = useContext(PeriodContext)
  if (!ctx) throw new Error('usePeriod must be used within PeriodProvider')
  return ctx
}
