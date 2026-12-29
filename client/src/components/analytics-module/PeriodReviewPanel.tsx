import { ReviewLayout } from './ReviewLayout'
import { useState, type ReactNode } from 'react'
import { CategoryReview } from './CategoryReview'
import { ReviewDetails } from './ReviewDetails'
import { SummaryCards } from './SummaryCards'
import type { PeriodReview, ReviewRow } from './period-review'

export function PeriodReviewPanel({ review, currency, summary, spending, income, trend }: {
  review: PeriodReview; currency: string; summary: boolean; spending: boolean; income: boolean; trend: ReactNode
}) {
  const [detail, setDetail] = useState<{ metric: string; id: string; total: boolean }>()
  const rows = [review.net, review.income.total, review.expense.total]
  const selected = detail && (detail.total ? rows : [...review.income.rows, ...review.expense.rows])
    .find(row => row.metric === detail.metric && row.id === detail.id)
  const open = (row: ReviewRow) => setDetail({ metric: row.metric, id: row.id, total: rows.includes(row) })
  if (!summary && !spending && !income) return trend
  return <>
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        <h2 className="font-medium">{review.current.label}</h2>
        {review.previous && <span className="flex items-center gap-2 text-muted-foreground">
          <span className="w-5 border-t border-dashed" />vs {review.previous.label}
        </span>}
      </div>
      {summary && <SummaryCards review={review} currency={currency} onOpen={open} />}
    </div>
    <ReviewLayout period={review.period} trend={trend} spending={spending} income={income}
      renderBreakdown={options => <CategoryReview {...options} review={review} currency={currency} onOpen={open} />} />
    {selected && <ReviewDetails review={review} currency={currency} row={selected} summary={detail.total} onClose={() => setDetail(undefined)} />}
  </>
}
