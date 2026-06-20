import { API_BASE } from './api'

export interface OgInfo {
  network: { name: string; chainId: number; explorer: string; storageExplorer: string }
  contract: string
  operator: string
  operatorBalance: string | null
  totalCommits: number | null
  storageIndexer: string
  compute: {
    ready: boolean
    provider: string
    model: string
    endpoint: string | null
    ledgerTx: string
  }
}

export const OG_STATIC: OgInfo = {
  network: {
    name: '0G Galileo Testnet',
    chainId: 16602,
    explorer: 'https://chainscan-galileo.0g.ai',
    storageExplorer: 'https://storagescan-galileo.0g.ai',
  },
  contract: '0xD1FeDEdc0A7828aB09e5E92Df0e61010eAD07ec2',
  operator: '0x87EE551c5685C977DE712d9f2FEE4C5E16923bbB',
  operatorBalance: null,
  totalCommits: null,
  storageIndexer: 'https://indexer-storage-testnet-turbo.0g.ai',
  compute: {
    ready: false,
    provider: '0xa48f01287233509FD694a22Bf840225062E67836',
    model: 'qwen/qwen2.5-omni-7b',
    endpoint: null,
    ledgerTx: '0xb316a33126680e3edd1a1ce71f2569bed8894e7aa7793ebb868982111799b89c',
  },
}

export async function fetchOg(): Promise<OgInfo> {
  const res = await fetch(`${API_BASE}/api/og`)
  if (!res.ok) throw new Error('og unavailable')
  return res.json()
}

export const addressUrl = (explorer: string, addr: string) => `${explorer}/address/${addr}`
export const txUrl = (explorer: string, hash: string) => `${explorer}/tx/${hash}`
export const shortHash = (s: string) => `${s.slice(0, 8)}…${s.slice(-6)}`
