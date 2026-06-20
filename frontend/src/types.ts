export type TxType = 'income' | 'expense'

export interface Transaction {
  id: string
  type: TxType
  amount: number
  category: string
  note: string
  date: string
}

export interface Profile {
  name: string
  country: string
  currency: string
  monthlyIncome: number
}

export interface Budget {
  category: string
  limit: number
}

export interface Entry {
  id: string
  domain: string
  text: string
  date: string
  amount?: number
  unit?: string
  tags?: string[]
}

export interface SageState {
  profile: Profile
  transactions: Transaction[]
  budgets: Budget[]
  entries: Entry[]
}
