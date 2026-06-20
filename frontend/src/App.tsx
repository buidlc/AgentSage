import { useEffect, useState } from 'react'
import Home from './components/Home'
import TopBar from './components/TopBar'
import Dashboard from './components/Dashboard'
import TelegramLink from './components/TelegramLink'
import { SageProvider } from './lib/store'
import { useWallet } from './lib/wallet'

const TG_TOKEN = new URLSearchParams(window.location.search).get('tg')

const VIEW_KEY = 'agent-sage-view'

export default function App() {
  const wallet = useWallet()
  const [atHome, setAtHome] = useState(() => localStorage.getItem(VIEW_KEY) === 'home')

  const onDashboard = !!wallet.address && !atHome
  useEffect(() => {
    if (onDashboard && window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search)
    }
  }, [onDashboard])

  if (TG_TOKEN) return <TelegramLink token={TG_TOKEN} />

  const goHome = () => {
    localStorage.setItem(VIEW_KEY, 'home')
    setAtHome(true)
  }
  const goDashboard = () => {
    localStorage.setItem(VIEW_KEY, 'dashboard')
    setAtHome(false)
  }

  if (!wallet.address) {
    return (
      <Home
        connecting={wallet.connecting}
        hasWallet={wallet.hasWallet}
        onConnect={wallet.connect}
      />
    )
  }

  if (atHome) {
    return (
      <Home
        connecting={wallet.connecting}
        hasWallet={wallet.hasWallet}
        onConnect={wallet.connect}
        connected
        onEnter={goDashboard}
      />
    )
  }

  return (
    <div className="min-h-screen">
      <TopBar address={wallet.address} />
      <SageProvider key={wallet.address} scope={wallet.address}>
        <Dashboard
          address={wallet.address}
          onHome={goHome}
          onDisconnect={wallet.disconnect}
        />
      </SageProvider>
    </div>
  )
}
