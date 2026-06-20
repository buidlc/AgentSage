import { getRecord, commitFor } from './chain'
import { uploadJson, downloadJson } from './storage'
import { keyFromSecret, encryptJson, decryptJson, isEnvelope } from './datacrypto'
import type { SageState } from '../types'

export async function loadUserState(
  address: string,
  signature: string,
): Promise<SageState | null> {
  const rootHash = await getRecord(address)
  if (!rootHash) return null
  return loadUserStateByHash(rootHash, signature)
}

export async function loadUserStateByHash(
  rootHash: string,
  signature: string,
): Promise<SageState | null> {
  const blob = await downloadJson<unknown>(rootHash)
  if (isEnvelope(blob)) {
    const key = await keyFromSecret(signature)
    return decryptJson<SageState>(key, blob)
  }
  return blob as SageState
}

export async function saveUserState(
  address: string,
  signature: string,
  state: SageState,
): Promise<{ rootHash: string; txHash: string }> {
  const key = await keyFromSecret(signature)
  const env = await encryptJson(key, state)
  const rootHash = await uploadJson(env)
  const txHash = await commitFor(address, rootHash)
  return { rootHash, txHash }
}
