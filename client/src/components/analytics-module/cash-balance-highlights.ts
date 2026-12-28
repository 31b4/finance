import { formatReportAmount, sumAmounts } from '../../lib/amount'
import type { AreaChartPoint } from '../common/interactive-area-chart'
import type { CashActivity, TrendDataPoint } from './types'

const income = 'hsl(var(--success))'
const spending = 'var(--review-negative)'
const investing = 'hsl(var(--cash-investing))'
export const cashLine = 'var(--cash-line, hsl(var(--primary)))'

export const cashColors = { income, spending, investing }

export const highlightKey = [
  { label: 'Income', color: income },
  { label: 'Spending', color: spending },
  { label: 'Investing', color: investing },
]

export function cashChartPoints(data: TrendDataPoint[]): AreaChartPoint[] {
  // Scale with the actual closes in view. The floor keeps tiny changes on a
  // nearly flat chart from looking significant. Projections never set the scale.
  const actual = data.filter(point => !point.projected).map(point => point.balance)
  const low = actual.length ? Math.min(...actual) : 0
  const high = actual.length ? Math.max(...actual) : 0
  const threshold = Math.max((high - low) * 0.08, Math.max(Math.abs(low), Math.abs(high)) * 0.02)

  return data.map(({ date, balance, smoothed, projected, activity }, index) => {
    const point: AreaChartPoint = { date, value: balance, reference: smoothed, projected }
    if (projected || !activity) return point

    const { income: earned, expenses, invested, sold, transfers } = activity
    const change = index ? balance - data[index - 1].balance : sumAmounts(Object.values(activity))
    // Reinvested sale proceeds should not make a spending drop look like a buy.
    const trade = invested && sold ? sumAmounts([invested, sold]) : invested || sold
    if (!change || Math.abs(change) < threshold) {
      // Keep offsetting pay and purchases discoverable without inventing a peak.
      const offset = Math.min(earned, -trade)
      if (offset > 0 && offset >= threshold && Math.abs(earned + trade) <= threshold) {
        point.marker = 'Offsetting income and investment'
        point.markerColors = [income, investing]
      }
    } else if (index) {
      // Shares describe flows in the direction of the move, not intraday order.
      // Keep ordinary transfers in the base color even on a mixed day.
      const up = change > 0
      const ordinary = up ? earned : -expenses
      const investment = up ? trade : -trade
      if (ordinary > 0 || investment > 0) {
        point.accents = [
          { color: up ? income : spending, weight: ordinary },
          { color: investing, weight: investment },
          { color: cashLine, weight: up ? transfers : -transfers },
        ].filter(part => part.weight > 0)
      }
    }
    return point
  })
}

export function cashActivityDetails(activity: CashActivity | undefined, currency: string) {
  if (!activity) return []
  const rows = [
    { label: 'Income', amount: activity.income, color: income },
    { label: 'Spending', amount: activity.expenses, color: spending },
    { label: 'Invested', amount: activity.invested, color: investing },
    { label: 'Sale proceeds', amount: activity.sold, color: investing },
    { label: 'Transfers', amount: activity.transfers, color: cashLine },
  ].filter(row => row.amount !== 0)
  const format = (amount: number) => formatReportAmount(amount, true) + ' ' + currency
  const details: { label: string; value: string; color?: string }[] = rows.map(({ label, amount, color }) => ({ label, color, value: format(amount) }))
  if (rows.length > 1) {
    details.push({ label: 'Net change', value: format(sumAmounts(Object.values(activity))) })
  }
  return details
}
