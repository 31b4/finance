// Day offsets share the snapshot's UTC generation date with cash_balance_path.
export const forecastKinds = ['income', 'expense', 'investment', 'one_off', 'transfer'] as const
export const forecastSources = ['scheduled', 'inferred', 'planned'] as const
export const forecastConfidence = ['high', 'medium', 'low'] as const
export const maxForecastEvents = 30

export type ForecastEvent = {
  day: number
  kind: typeof forecastKinds[number]
  amount: number
  label: string
  source: typeof forecastSources[number]
  event_ref?: string
  confidence: typeof forecastConfidence[number]
  reason: string
}

function shortText(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit
}

export function isForecastEvent(value: unknown): value is ForecastEvent {
  if (!value || typeof value !== 'object') return false
  const event = value as ForecastEvent
  return Number.isInteger(event.day) && event.day >= 1 && event.day <= 90 &&
    forecastKinds.includes(event.kind) && forecastSources.includes(event.source) &&
    forecastConfidence.includes(event.confidence) &&
    shortText(event.label, 64) && shortText(event.reason, 180) &&
    (event.source === 'scheduled' ? shortText(event.event_ref, 160) : event.event_ref === undefined) &&
    Number.isFinite(event.amount) && Math.abs(event.amount) <= 1e15 && event.amount !== 0 &&
    (event.kind !== 'income' || event.amount > 0) && (event.kind !== 'expense' || event.amount < 0)
}
