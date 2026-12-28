import { useId } from 'react'
import { accentColors } from '../common/chart-accents'
import { cashColors, cashLine } from './cash-balance-highlights'
import { ArrowDownLeft, ArrowUpRight, ArrowLeftRight, ChevronLeft, ChevronRight, Diamond, TrendingUp } from 'lucide-react'
import type { ForecastEvent } from '../../../../shared/forecast-events'

const categories = {
  income: { label: 'Income', color: cashColors.income, icon: ArrowDownLeft },
  expense: { label: 'Expense', color: cashColors.spending, icon: ArrowUpRight },
  investment: { label: 'Investment', color: cashColors.investing, icon: TrendingUp },
  one_off: { label: 'One-off', color: 'var(--chart-category-1)', icon: Diamond },
  transfer: { label: 'Transfer', color: cashLine, icon: ArrowLeftRight },
}
const sources = { scheduled: 'Scheduled', inferred: 'Estimated from history', planned: 'Planned' }

export type EventDay = {
  timestamp: number; label: string; expected: number; events: ForecastEvent[]
  previous: { x: number; y: number }
}

export function ForecastColorKey({ days }: { days: EventDay[] }) {
  const kinds = new Set(days.flatMap(day => day.events.map(event => event.kind)))
  return <div role="group" aria-label="Forecast line colors" className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    {[...kinds].map(kind => <span key={kind} className="inline-flex items-center gap-1.5">
      <span className="h-0.5 w-4 rounded-full" style={{ backgroundColor: categories[kind].color }} />{categories[kind].label}
    </span>)}
  </div>
}

function signedAmount(amount: number) {
  return amount.toLocaleString('hu-HU', { signDisplay: 'always', maximumFractionDigits: 2 }) + ' HUF'
}

// Recharts supplies the scaled endpoints of the actual daily line segment.
// As in Cash Balance Trend, mix only contributions in the direction of the
// close. Counterflows remain in the details without inventing intraday peaks.
export function EventSegment({ x1, y1, x2, y2, day, selected, onSelect, onHover }: {
  x1?: number; y1?: number; x2?: number; y2?: number
  day: EventDay; selected: boolean; onSelect: () => void; onHover: (day?: EventDay) => void
}) {
  const id = useId()
  const direction = Math.sign(day.expected - day.previous.y)
  const weights = new Map<string, number>()
  for (const event of day.events) {
    const color = categories[event.kind].color
    if (Math.sign(event.amount) === direction) weights.set(color, (weights.get(color) ?? 0) + Math.abs(event.amount))
  }
  const colors = accentColors(Array.from(weights, ([color, weight]) => ({ color, weight })), 'hsl(var(--forecast))')
  const line = { x1, y1, x2, y2 }
  return <g role="button" tabIndex={0} aria-label={day.label + ' · ' + day.events.map(event => event.label).join(', ')}
    aria-pressed={selected} className="group cursor-pointer outline-none" onClick={onSelect}
    onPointerEnter={event => { if (event.pointerType === 'mouse') onHover(day) }} onPointerLeave={() => onHover()}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onSelect()
      }
    }}>
    {colors && <>
      <linearGradient id={id} gradientUnits="userSpaceOnUse" {...line}>
        {colors.stops.map((stop, i) => <stop key={i} offset={stop.offset} stopColor={stop.color} />)}
      </linearGradient>
      <line {...line} stroke={`url(#${id})`} strokeWidth={3} strokeLinecap="round" />
    </>}
    <line {...line} stroke="transparent" strokeWidth={12} />
    <circle cx={x2} cy={y2} r={10} fill="transparent" className="group-focus-visible:stroke-foreground" />
    {selected && <circle cx={x2} cy={y2} r={8} fill="none" stroke="hsl(var(--foreground))" strokeOpacity={0.7} />}
    {day.events.slice(0, 3).map((event, index) => {
      const color = categories[event.kind].color
      return <circle key={index} cx={x2} cy={y2} transform={`translate(${-index * 7} 0)`} r={3}
        fill={event.source === 'scheduled' ? color : 'hsl(var(--card))'} stroke={color} strokeWidth={2} />
    })}
  </g>
}

export function EventTooltip({ events }: { events: ForecastEvent[] }) {
  return <div className="mt-2 max-w-56 space-y-2 border-t pt-2 text-xs">
    {events.slice(0, 2).map((event, index) => <div key={index}>
      <p className="break-words font-semibold">{event.label} · {signedAmount(event.amount)}</p>
      <p className="text-muted-foreground">{sources[event.source]} · {event.confidence} confidence</p>
      <p className="mt-0.5 break-words">{event.reason}</p>
    </div>)}
    {events.length > 2 && <p>+{events.length - 2} more on this day</p>}
  </div>
}

export function ForecastEvents({ days, selected, onSelect }: {
  days: EventDay[]; selected: number; onSelect: (index: number) => void
}) {
  const day = days[selected]
  const button = 'grid size-8 place-items-center rounded-lg border bg-card hover:bg-secondary disabled:opacity-40'
  return <section aria-label="Forecast events" className="mt-4 rounded-xl border bg-background/40">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b px-3 py-2 sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h4 className="text-sm font-semibold">Forecast events</h4>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-current" />Scheduled</span>
          <span className="flex items-center gap-1.5"><span className="size-2 rounded-full border-2 border-current" />Estimated or planned</span>
        </div>
      </div>
      <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
        <button type="button" className={button} aria-label="Previous forecast event date" disabled={!selected} onClick={() => onSelect(selected - 1)}><ChevronLeft className="size-4" /></button>
        <span className="min-w-36 text-center text-xs font-medium tabular-nums">{day.label} <span className="ml-1 text-muted-foreground">{selected + 1} / {days.length}</span></span>
        <button type="button" className={button} aria-label="Next forecast event date" disabled={selected === days.length - 1} onClick={() => onSelect(selected + 1)}><ChevronRight className="size-4" /></button>
      </div>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <span className="sr-only">{day.label}</span>
      <ul className="max-h-72 divide-y overflow-y-auto px-3 sm:px-4" key={day.timestamp}>
        {day.events.map((event, index) => {
          const { icon: Icon, label, color } = categories[event.kind]
          return <li key={index} className="flex gap-3 py-3">
            <span style={{ color }} className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-current/10"><Icon className="size-4" /></span>
            <div className="min-w-0 flex-1 break-words">
              <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-sm font-semibold">
                <span>{event.label}</span><span className="tabular-nums">{signedAmount(event.amount)}</span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{label} · {sources[event.source]} · {event.confidence} confidence</p>
              <p className="mt-1 text-[13px]">{event.reason}</p>
            </div>
          </li>
        })}
      </ul>
    </div>
  </section>
}
