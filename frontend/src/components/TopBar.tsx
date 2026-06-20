import { shortAddress } from '../lib/wallet'
import LanguageSwitcher from './LanguageSwitcher'

interface Props {
  address: string
}

export default function TopBar({ address }: Props) {
  return (
    <header>
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <span className="text-xl leading-none tracking-tight text-bone">Agent Sage</span>
        <div className="flex items-center gap-2.5">
          <LanguageSwitcher />
          <span
            title={address}
            className="hidden items-center gap-2 rounded-full border border-line bg-surface px-3 py-2 text-xs text-bone-dim sm:flex"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-sage" />
            {shortAddress(address)}
          </span>
        </div>
      </div>
    </header>
  )
}
