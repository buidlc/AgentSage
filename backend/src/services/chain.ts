import { ethers } from 'ethers'
import { NETWORK, PRIVATE_KEY, LEDGER_VAULT } from '../config'

const ABI = [
  'function commit(string rootHash) external',
  'function commitFor(address user, string rootHash) external',
  'function getRecord(address user) external view returns (string)',
  'function updateCount(address user) external view returns (uint256)',
  'function totalUpdates() external view returns (uint256)',
  'function operator() external view returns (address)',
  'event RecordCommitted(address indexed user, string rootHash, uint256 index)',
]

function contract(withSigner = false) {
  const provider = new ethers.JsonRpcProvider(NETWORK.rpc)
  const runner = withSigner ? new ethers.Wallet(PRIVATE_KEY, provider) : provider
  return new ethers.Contract(LEDGER_VAULT, ABI, runner)
}

export function vaultConfigured() {
  return Boolean(LEDGER_VAULT)
}

export function vaultAddress() {
  return LEDGER_VAULT || null
}

export function deriveAddress(userId: string): string {
  if (ethers.isAddress(userId)) return ethers.getAddress(userId)
  return ethers.getAddress(ethers.dataSlice(ethers.id(userId), 12))
}

export async function commitFor(user: string, rootHash: string): Promise<string> {
  const tx = await contract(true).commitFor(user, rootHash)
  const receipt = await tx.wait()
  return receipt.hash
}

export async function getRecord(user: string): Promise<string> {
  return contract().getRecord(user)
}

export async function recordStats(user: string): Promise<{ updateCount: number; totalUpdates: number }> {
  const c = contract()
  const [updates, total] = await Promise.all([c.updateCount(user), c.totalUpdates()])
  return { updateCount: Number(updates), totalUpdates: Number(total) }
}

export async function recordHistory(
  user: string,
): Promise<{ rootHash: string; index: number; txHash: string; time: number }[]> {
  const c = contract()
  const logs = await c.queryFilter(c.filters.RecordCommitted(user))
  const provider = new ethers.JsonRpcProvider(NETWORK.rpc)
  const blockNums = [...new Set(logs.map((l: any) => l.blockNumber as number))]
  const times = new Map<number, number>()
  await Promise.all(
    blockNums.map(async (bn) => {
      try {
        const b = await provider.getBlock(bn)
        if (b) times.set(bn, Number(b.timestamp) * 1000)
      } catch {}
    }),
  )
  return logs
    .map((l: any) => ({
      rootHash: String(l.args?.rootHash ?? ''),
      index: Number(l.args?.index ?? 0),
      txHash: String(l.transactionHash ?? ''),
      time: times.get(l.blockNumber) ?? 0,
    }))
    .filter((h) => h.rootHash)
    .sort((a, b) => b.index - a.index)
}

export async function vaultTotals(): Promise<number> {
  return Number(await contract().totalUpdates())
}

export const registryConfigured = vaultConfigured
export const setMemoryPointer = commitFor
export const getMemoryPointer = getRecord
