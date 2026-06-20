import { ethers } from 'hardhat'

async function main() {
  const [deployer] = await ethers.getSigners()
  console.log('Deploying LedgerVault with operator:', deployer.address)

  const factory = await ethers.getContractFactory('LedgerVault')
  const contract = await factory.deploy()
  await contract.waitForDeployment()

  const address = await contract.getAddress()
  console.log('LedgerVault deployed:', address)
  console.log('operator():', await contract.operator())
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
