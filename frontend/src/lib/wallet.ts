import { useCallback, useEffect, useState } from 'react'
import { ethers } from 'ethers'
import { OG_STATIC } from './og'
import { UNLOCK_MESSAGE } from './datakey'

const OG_TESTNET = {
  chainId: '0x40DA',
  chainName: '0G Galileo Testnet',
  nativeCurrency: { name: '0G', symbol: '0G', decimals: 18 },
  rpcUrls: ['https://evmrpc-testnet.0g.ai'],
  blockExplorerUrls: ['https://chainscan-galileo.0g.ai'],
}

const VAULT_ABI = ['function commit(string rootHash) external']

export async function signMessage(message: string): Promise<string> {
  const injected = pickProvider()
  if (!injected) throw new Error('No wallet found')
  const provider = new ethers.BrowserProvider(injected)
  const signer = await provider.getSigner()
  return signer.signMessage(message)
}

export async function commitWithWallet(rootHash: string): Promise<string> {
  const injected = pickProvider()
  if (!injected) throw new Error('No wallet found')
  try {
    await injected.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: OG_TESTNET.chainId }] })
  } catch (e: any) {
    if (e?.code === 4902) {
      await injected.request({ method: 'wallet_addEthereumChain', params: [OG_TESTNET] })
    }
  }
  const provider = new ethers.BrowserProvider(injected)
  const signer = await provider.getSigner()
  const contract = new ethers.Contract(OG_STATIC.contract, VAULT_ABI, signer)
  const tx = await contract.commit(rootHash)
  const receipt = await tx.wait()
  return receipt.hash as string
}

type Provider = any

const SESSION_TTL_MS = 4 * 60 * 60 * 1000
const SESSION_KEY = 'agent-sage-session'

function startSession() {
  try {
    localStorage.setItem(SESSION_KEY, String(Date.now()))
  } catch {}
}
function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY)
  } catch {}
}
function sessionRemaining(): number {
  try {
    const ts = Number(localStorage.getItem(SESSION_KEY))
    if (!ts) return 0
    return Math.max(0, ts + SESSION_TTL_MS - Date.now())
  } catch {
    return 0
  }
}

const announced: { name: string; provider: Provider }[] = []
if (typeof window !== 'undefined') {
  window.addEventListener('eip6963:announceProvider', (e: any) => {
    const d = e?.detail
    if (d?.provider && !announced.some((a) => a.provider === d.provider)) {
      announced.push({ name: d.info?.name ?? 'Wallet', provider: d.provider })
    }
  })
  window.dispatchEvent(new Event('eip6963:requestProvider'))
}

function pickProvider(): Provider | undefined {
  const mm = announced.find((a) => /metamask/i.test(a.name))
  if (mm) return mm.provider
  if (announced[0]) return announced[0].provider

  const eth = (window as any).ethereum
  if (!eth) return undefined
  if (Array.isArray(eth.providers) && eth.providers.length) {
    return eth.providers.find((p: any) => p.isMetaMask) ?? eth.providers[0]
  }
  return eth
}

export function useWallet() {
  const [address, setAddress] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)
  const [hasWallet, setHasWallet] = useState(false)

  useEffect(() => {
    let cancelled = false
    let bound: Provider | undefined
    let expiryTimer: ReturnType<typeof setTimeout> | undefined
    const onAccounts = (a: string[]) => {
      if (a?.length && sessionRemaining() > 0) setAddress(a[0])
      else setAddress(null)
    }
    const onChain = () => {}

    async function restore(attempt = 0) {
      if (cancelled) return

      window.dispatchEvent(new Event('eip6963:requestProvider'))
      const provider = pickProvider()
      setHasWallet(!!provider)

      const remaining = sessionRemaining()
      if (remaining <= 0) {
        clearSession()
        if (!provider && attempt < 10) setTimeout(() => restore(attempt + 1), 200)
        return
      }

      if (provider) {
        try {
          const a: string[] = await provider.request({ method: 'eth_accounts' })
          if (!cancelled && a?.length) {
            setAddress(a[0])
            expiryTimer = setTimeout(() => {
              clearSession()
              setAddress(null)
            }, remaining)
          }
        } catch {}
        bound = provider
        provider.on?.('accountsChanged', onAccounts)
        provider.on?.('chainChanged', onChain)
        return
      }

      if (attempt < 10) setTimeout(() => restore(attempt + 1), 200)
    }

    restore()
    return () => {
      cancelled = true
      if (expiryTimer) clearTimeout(expiryTimer)
      bound?.removeListener?.('accountsChanged', onAccounts)
      bound?.removeListener?.('chainChanged', onChain)
    }
  }, [])

  const connect = useCallback(async () => {
    const provider = pickProvider()
    if (!provider) {
      window.open('https://metamask.io/download', '_blank')
      return
    }
    setConnecting(true)
    try {
      const accounts: string[] = await provider.request({ method: 'eth_requestAccounts' })
      const addr = accounts?.[0]
      if (!addr) return

      const sig: string = await provider.request({
        method: 'personal_sign',
        params: [UNLOCK_MESSAGE, addr],
      })
      const exp = Date.now() + SESSION_TTL_MS
      try {
        sessionStorage.setItem(
          `agent-sage-unlock:${addr.toLowerCase()}`,
          JSON.stringify({ sig, exp }),
        )
      } catch {}

      startSession()
      setAddress(addr)
      try {
        await provider.request({ method: 'wallet_addEthereumChain', params: [OG_TESTNET] })
      } catch {}
    } catch {
    } finally {
      setConnecting(false)
    }
  }, [])

  const disconnect = useCallback(() => {
    clearSession()
    setAddress(null)
  }, [])

  return { address, connect, disconnect, connecting, hasWallet }
}

export function shortAddress(a: string) {
  return `${a.slice(0, 6)}…${a.slice(-4)}`
}
