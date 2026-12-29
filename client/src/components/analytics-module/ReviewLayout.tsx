import type { ReactNode } from 'react'
import type { TimePeriod } from './types'

type Breakdown = { spending: boolean; income: boolean; paired: boolean }

export function ReviewLayout({ period, trend, spending, income, renderBreakdown }: {
  period: TimePeriod
  trend: ReactNode
  spending: boolean
  income: boolean
  renderBreakdown: (options: Breakdown) => ReactNode
}) {
  if (!spending && !income) return trend

  if (period === 'month') {
    const categories = renderBreakdown({ spending, income, paired: !!trend })
    if (!trend) return categories
    return <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="order-last min-w-0 xl:order-first xl:flex xl:[&>*]:w-full">{trend}</div>
      {categories}
    </div>
  }

  return <>
    {trend}
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>:only-child]:col-span-full">
      {spending && renderBreakdown({ spending: true, income: false, paired: false })}
      {income && renderBreakdown({ spending: false, income: true, paired: false })}
    </div>
  </>
}
