export interface NetWorthResponseDto {
  net_worth: number | null
  currency: string
  accounts: AccountNetWorth[]
  rates_fetched: boolean
  missing_currencies: string[]
}

export interface AccountNetWorth {
  id: string
  balance: number
  currency: string
  balance_in_master: number | null
}
