import { ethers } from 'ethers'
import { createRequire } from 'node:module'
import { NETWORK, PRIVATE_KEY } from '../config'
import { computeBalance } from '../services/compute'

const require = createRequire(import.meta.url)
const { createZGComputeNetworkBroker } =
  require('@0gfoundation/0g-compute-ts-sdk') as typeof import('@0gfoundation/0g-compute-ts-sdk')

async function main() {
  const provider = new ethers.JsonRpcProvider(NETWORK.rpc)
  const wallet = new ethers.Wallet(PRIVATE_KEY, provider)
  const gas = await provider.getBalance(wallet.address)
  console.log('operator wallet:', wallet.address)
  console.log('gas balance (native 0G):', ethers.formatEther(gas))
  const cb = await computeBalance()
  console.log('compute ledger (main account):', cb ?? '(could not read)')

  const broker = await createZGComputeNetworkBroker(wallet)
  const providers = await broker.ledger.getProvidersWithBalance('inference')
  let sub = 0n
  for (const [addr, bal, pending] of providers) {
    sub += bal
    console.log(`  provider ${addr}: ${ethers.formatEther(bal)} (pending refund ${ethers.formatEther(pending)})`)
  }
  console.log('inference in provider sub-accounts:', ethers.formatEther(sub))
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e)
  process.exit(1)
})
