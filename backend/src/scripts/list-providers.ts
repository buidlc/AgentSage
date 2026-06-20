import { ethers } from 'ethers'
import { createRequire } from 'node:module'
import { NETWORK, PRIVATE_KEY } from '../config'

const require = createRequire(import.meta.url)
const { createZGComputeNetworkBroker } =
  require('@0gfoundation/0g-compute-ts-sdk') as typeof import('@0gfoundation/0g-compute-ts-sdk')

async function main() {
  const wallet = new ethers.Wallet(PRIVATE_KEY, new ethers.JsonRpcProvider(NETWORK.rpc))
  const broker = await createZGComputeNetworkBroker(wallet)
  const services = await broker.inference.listService()
  console.log(`${services.length} providers:`)
  for (const s of services) {
    const addr = (s as any).provider ?? (s as any).providerAddress
    console.log('-', addr, '|', (s as any).serviceType, '|', (s as any).model)
  }
}

main().catch((e) => {
  console.error('ERR:', e?.message ?? e)
  process.exit(1)
})
