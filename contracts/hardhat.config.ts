import { HardhatUserConfig } from 'hardhat/config'
import '@nomicfoundation/hardhat-ethers'
import dotenv from 'dotenv'

dotenv.config({ path: '.env.local' })
dotenv.config()

const PRIVATE_KEY = process.env.PRIVATE_KEY ?? ''

const config: HardhatUserConfig = {
  solidity: '0.8.24',
  networks: {
    '0g-testnet': {
      url: process.env.RPC_URL ?? 'https://evmrpc-testnet.0g.ai',
      chainId: 16602,
      accounts: PRIVATE_KEY ? [PRIVATE_KEY] : [],
    },
  },
}

export default config
