import { ethers } from 'ethers'
import { createRequire } from 'node:module'
import { promises as fs } from 'fs'
import os from 'os'
import path from 'path'
import crypto from 'crypto'
import { NETWORK, PRIVATE_KEY } from '../config'

const require = createRequire(import.meta.url)
const { Indexer, ZgFile } =
  require('@0gfoundation/0g-storage-ts-sdk') as typeof import('@0gfoundation/0g-storage-ts-sdk')

const indexer = new Indexer(NETWORK.storageIndexer)

function signer() {
  const provider = new ethers.JsonRpcProvider(NETWORK.rpc)
  return new ethers.Wallet(PRIVATE_KEY, provider)
}

export async function uploadJson(obj: unknown): Promise<string> {
  const tmp = path.join(os.tmpdir(), `mneme-${crypto.randomUUID()}.json`)
  await fs.writeFile(tmp, JSON.stringify(obj))
  const file = await ZgFile.fromFilePath(tmp)
  try {
    const [tree, treeErr] = await file.merkleTree()
    if (treeErr) throw new Error(`merkle: ${treeErr}`)
    const rootHash = tree!.rootHash()
    const [, uploadErr] = await indexer.upload(file, NETWORK.rpc, signer())
    if (uploadErr) throw new Error(`upload: ${uploadErr}`)
    return rootHash as string
  } finally {
    await file.close()
    await fs.unlink(tmp).catch(() => {})
  }
}

export async function downloadJson<T = unknown>(rootHash: string): Promise<T> {
  const tmp = path.join(os.tmpdir(), `mneme-dl-${crypto.randomUUID()}.json`)
  const err = await indexer.download(rootHash, tmp, true)
  if (err) throw new Error(`download: ${err}`)
  try {
    return JSON.parse(await fs.readFile(tmp, 'utf-8')) as T
  } finally {
    await fs.unlink(tmp).catch(() => {})
  }
}
