import { useState } from 'react'
import type { Domain } from '../lib/domains'
import { useSage } from '../lib/store'
import { ymd } from '../lib/finance'

export default function LogBar({ domain }: { domain: Domain }) {
  const { addEntry } = useSage()
  const [text, setText] = useState('')
  const [amount, setAmount] = useState('')

  function submit() {
    const value = text.trim()
    if (!value) return
    const n = parseFloat(amount.replace(',', '.'))
    const hasNumber = Number.isFinite(n)
    addEntry({
      domain: domain.id,
      text: value,
      date: ymd(new Date()),
      amount: hasNumber ? n : undefined,
      unit: hasNumber && domain.unitHint ? domain.unitHint : undefined,
    })
    setText('')
    setAmount('')
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder={domain.placeholder}
          className="flex-1 rounded-xl bg-surface-2 px-4 py-2.5 text-sm text-bone outline-none placeholder:text-muted"
        />
        <input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          inputMode="decimal"
          placeholder="number"
          className="w-full rounded-xl bg-surface-2 px-4 py-2.5 text-sm text-bone outline-none placeholder:text-muted sm:w-28"
        />
        <button
          onClick={submit}
          className="rounded-xl bg-white px-5 py-2.5 text-sm font-medium text-bg transition hover:bg-white/90"
        >
          Log
        </button>
      </div>
    </div>
  )
}
