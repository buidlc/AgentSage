import { ethers } from 'ethers'
import { createRequire } from 'node:module'
import { NETWORK, PRIVATE_KEY } from '../config'

const require = createRequire(import.meta.url)
const { createZGComputeNetworkBroker } =
  require('@0gfoundation/0g-compute-ts-sdk') as typeof import('@0gfoundation/0g-compute-ts-sdk')

async function main() {
  const amount = Number(process.argv[2] ?? '3')
  const provider = new ethers.JsonRpcProvider(NETWORK.rpc)
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider)
  console.log('wallet:', wallet.address)
  console.log('balance:', ethers.formatEther(await provider.getBalance(wallet.address)), '0G')

  const broker = await createZGComputeNetworkBroker(wallet)
  try {
    await broker.ledger.addLedger(amount)
    console.log(`ledger created with ${amount} 0G`)
  } catch (e) {
    console.log('addLedger failed, trying depositFund:', (e as Error).message)
    await broker.ledger.depositFund(amount)
    console.log(`deposited ${amount} 0G`)
  }

  const services = await broker.inference.listService()
  console.log(`\n${services.length} inference providers:`)
  for (const s of services.slice(0, 12)) {
    const addr = (s as any).provider ?? (s as any).providerAddress
    console.log(`- ${addr} | ${s.serviceType} | ${s.model}`)
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
