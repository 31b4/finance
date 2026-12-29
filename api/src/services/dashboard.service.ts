import { convertCurrency, sumConversions } from '../../../shared/currency'
import { AccountRepository } from '../repositories/account.repository'
import { NetWorthResponseDto, AccountNetWorth } from '../dtos/dashboard.dto'
import { getExchangeRates } from '../utils/exchange-rate.util'

export class DashboardService {
  constructor(private accountRepo: AccountRepository) {}

  async getNetWorth(currency: string = 'HUF'): Promise<NetWorthResponseDto> {
    // Get all accounts - need type field too
    const accounts = await this.accountRepo.findAll()

    if (!accounts || accounts.length === 0) {
      return { net_worth: 0, currency, accounts: [], rates_fetched: false, missing_currencies: [] }
    }

    // Fetch exchange rates from master currency
    const rates = await getExchangeRates(currency)

    const includedAccounts = accounts.filter(account => account.type !== 'investment' && account.archived_at == null && !account.exclude_from_net_worth)
    const conversions = includedAccounts.map(account => convertCurrency(account.balance, account.currency, currency, rates))
    const total = sumConversions(conversions)
    const accountDetails: AccountNetWorth[] = includedAccounts.map((account, index) => ({
      id: account.id,
      balance: account.balance,
      currency: account.currency,
      balance_in_master: conversions[index].value,
    }))

    return {
      net_worth: total.value,
      currency,
      accounts: accountDetails,
      rates_fetched: Object.keys(rates).length > 0,
      missing_currencies: total.missingCurrencies,
    }
  }
}
