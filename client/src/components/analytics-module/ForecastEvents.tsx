import { useId } from 'react'
import type { ChartCoordinate } from '../common/balance-curve'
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
  range: [number, number]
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
export function EventSegment({ from, to, command, previousEnd, nextStart, day, selected, onSelect, onHover }: {
  from: ChartCoordinate; to: ChartCoordinate; command: string
  previousEnd?: number; nextStart?: number
  day: EventDay; selected: boolean; onSelect: () => void; onHover: (day?: EventDay) => void
}) {
  const id = useId()
  const direction = Math.sign(from.y - to.y) // SVG y increases downwards.
  const weights = new Map<string, number>()
  for (const event of day.events) {
    const color = categories[event.kind].color
    if (Math.sign(event.amount) === direction) weights.set(color, (weights.get(color) ?? 0) + Math.abs(event.amount))
  }
  const colors = accentColors(Array.from(weights, ([color, weight]) => ({ color, weight })), 'hsl(var(--forecast))')
  const path = `M${from.x} ${from.y}${command}`
  // Split the space between events equally. On narrow charts an unbounded
  // touch target could swallow the entire preceding day's movement.
  const radius = 7
  const left = previousEnd == null ? from.x - radius : (previousEnd + from.x) / 2
  const right = nextStart == null ? to.x + radius : (to.x + nextStart) / 2
  return <g role="button" tabIndex={0} aria-label={day.label + ' · ' + day.events.map(event => event.label).join(', ')}
    aria-pressed={selected} className="group cursor-pointer outline-none" onClick={onSelect}
    onPointerEnter={event => { if (event.pointerType === 'mouse') onHover(day) }} onPointerLeave={() => onHover()}
    onKeyDown={event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        onSelect()
      }
    }}>
    {colors && <linearGradient id={id} gradientUnits="userSpaceOnUse" x1={from.x} y1={from.y} x2={to.x} y2={to.y}>
      {colors.stops.map((stop, i) => <stop key={i} offset={stop.offset} stopColor={stop.color} />)}
    </linearGradient>}
    <path d={path} stroke={colors ? `url(#${id})` : 'hsl(var(--forecast))'} strokeWidth={selected ? 3.5 : 2.5}
      pointerEvents="none" className="group-focus-visible:stroke-foreground" />
    <clipPath id={`${id}-hit`}>
      <rect x={left} y={Math.min(from.y, to.y) - radius} width={right - left} height={Math.abs(to.y - from.y) + 2 * radius} />
    </clipPath>
    <path d={path} stroke="transparent" strokeWidth={2 * radius} strokeLinecap="round" clipPath={`url(#${id}-hit)`} />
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
      <h4 className="text-sm font-semibold">Forecast events</h4>
      <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-between">
        <button type="button" className={button} aria-label="Previous forecast event date" disabled={!selected} onClick={() => onSelect(selected - 1)}><ChevronLeft className="size-4" /></button>
        <span className="min-w-36 text-center text-xs font-medium tabular-nums">{day.label} <span className="ml-1 text-muted-foreground">{selected + 1} / {days.length}</span></span>
        <button type="button" className={button} aria-label="Next forecast event date" disabled={selected === days.length - 1} onClick={() => onSelect(selected + 1)}><ChevronRight className="size-4" /></button>
      </div>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <span className="sr-only">{day.label}</span>
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b px-3 py-2 text-xs tabular-nums text-muted-foreground sm:px-4">
        <span>Expected cash <strong className="font-semibold text-foreground">{day.expected.toLocaleString('hu-HU')} HUF</strong></span>
        <span>Possible range {day.range[0].toLocaleString('hu-HU')} – {day.range[1].toLocaleString('hu-HU')} HUF</span>
      </div>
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
