import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { PointerEvent, ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '../../lib/utils'
import { calendarTicks } from './calendar-ticks'

// Adapted from EasyUI's Interactive Area Chart (MIT; see licenses/easyui.txt).
// Retains the reference's smooth SVG curve, reveal and scrubbing treatment.
// Readouts use original observations; bounded controls prevent visual overshoot
// and every missing observation still breaks the line and fill.
type Accent = { color: string; weight: number }
export type AreaChartPoint = {
  date: string
  value: number | null
  reference?: number | null
  projected?: boolean
  marker?: string
  markerColors?: [string, string]
  // Relative shares of the stroke from the previous observation to this one.
  accents?: Accent[]
}
type Series = { label: string; color: string; dashed?: boolean; step?: boolean }
type InteractiveAreaChartProps = {
  data: AreaChartPoint[]
  label: string
  formatValue: (value: number | null) => string
  color?: string
  title?: string
  controls?: ReactNode
  showChange?: boolean
  periodLabel?: string
  reference?: Series
  hidden?: boolean
  showReadout?: boolean
  className?: string
  activeIndex?: number | null
  onInspect?: (index: number | null) => void
  showTooltip?: boolean
  plotLegend?: ReactNode
  getDetails?: (index: number) => { label: string; value: string; color?: string }[]
  // Shares the legend row, so toggling the reference line keeps it in place.
  footer?: ReactNode
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)
const finite = (value: number | null | undefined): value is number => value != null && Number.isFinite(value)
const fullDate = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })

type ColorStop = { offset: number; color: string }
type Tint = { color: string; center: number; share: number }
type CurveAccent = {
  index: number; line: string; stops: ColorStop[]; tints: Tint[]
  x1: number; y1: number; x2: number; y2: number
}

function accentColors(accents: Accent[], base: string) {
  const parts = accents.filter(part => finite(part.weight) && part.weight > 0)
  const total = parts.reduce((sum, part) => sum + part.weight, 0)
  if (!finite(total) || !parts.some(part => part.color !== base)) return null

  // Center each blend on the proportional boundary. Cap its width on both
  // sides so even a small share retains a stretch of its own color.
  const stops = [{ offset: 0, color: base }]
  const tints: Tint[] = []
  let offset = 0
  for (const [i, { color, weight }] of parts.entries()) {
    const share = weight / total
    if (color !== base) tints.push({ color, center: offset + share / 2, share })
    const fade = (neighbor?: Accent) => neighbor
      ? Math.min(0.06, Math.min(weight, neighbor.weight) / total / 3)
      : Math.min(0.16, weight / total / 3)
    stops.push({ offset: offset + fade(parts[i - 1]), color })
    offset += share
    stops.push({ offset: offset - fade(parts[i + 1]), color })
  }

  stops.push({ offset: 1, color: base })
  return { stops, tints }
}

// A repeating dot pattern keeps the number of SVG elements independent of
// screen resolution. Each continuous run fades out at its own baseline.
function MovementFill({ id, area, moves, color, width, height }: {
  id: string; area: string; moves: CurveAccent[]; color: string; width: number; height: number
}) {
  const colors = [...new Set(moves.flatMap(move => move.tints.map(tint => tint.color)))]
  const spacing = width / moves.length
  const radius = clamp(spacing, 11, Math.min(78, width * 0.18))
  const strength = clamp(0.47 + spacing / 150, 0, 1)
  return <g pointerEvents="none">
    <defs>
      <pattern id={`${id}-grid`} patternUnits="userSpaceOnUse" width={3.5} height={3.5}>
        <circle cx={1.75} cy={1.75} r={0.83} fill="white" />
      </pattern>
      <linearGradient id={`${id}-depth`} x1="0" x2="0" y1="0" y2="1">
        <stop offset={0} stopColor="white" />
        <stop offset={0.32} stopColor="white" stopOpacity={0.94} />
        <stop offset={0.62} stopColor="white" stopOpacity={0.65} />
        <stop offset={1} stopColor="white" stopOpacity={0} />
      </linearGradient>
      <mask id={`${id}-dots`}>
        <rect width="100%" height="100%" fill={`url(#${id}-grid)`} />
      </mask>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
        <path d={area} fill={`url(#${id}-depth)`} mask={`url(#${id}-dots)`} />
      </mask>
      {colors.map((hue, i) => <radialGradient key={hue} id={`${id}-tint-${i}`}>
        <stop offset={0} stopColor={hue} stopOpacity={0.62} />
        <stop offset={0.32} stopColor={hue} stopOpacity={0.47} />
        <stop offset={0.72} stopColor={hue} stopOpacity={0.125} />
        <stop offset={1} stopColor={hue} stopOpacity={0} />
      </radialGradient>)}
    </defs>
    <g mask={`url(#${id})`}>
      <rect width="100%" height="100%" fill={color} opacity={0.15} />
      {moves.map(({ index, tints, x1, x2, y1, y2 }) => tints.map(({ center, share, color: hue }, i) => {
        // Keep each tint centered on its part of the move, including steep
        // mixed days. Scaling both radii by sqrt(share) weights the area.
        const scale = Math.sqrt(share)
        const cx = x1 + (x2 - x1) * center
        const cy = y1 + (y2 - y1) * center + Math.min(11, height * 0.065) * scale
        return <ellipse key={`${index}-${i}`} cx={cx} cy={cy} rx={radius * scale}
          ry={(Math.abs(y2 - y1) / 2 + height * 0.36) * scale}
          fill={`url(#${id}-tint-${colors.indexOf(hue)})`} opacity={strength * scale} />
      }))}
    </g>
  </g>
}

export function InteractiveAreaChart({ data, label, formatValue, color = 'hsl(var(--primary))', title, controls, showChange = false, periodLabel = 'in period', reference, hidden = false, showReadout = false, className, activeIndex, onInspect, showTooltip = true, plotLegend, getDetails, footer }: InteractiveAreaChartProps) {
  const uid = useId().replaceAll(':', '')
  const reduce = useReducedMotion()
  const wrapRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 640, height: 240 })
  const [selection, setSelection] = useState<{ data: AreaChartPoint[]; index: number } | null>(null)
  const internalIndex = selection?.data === data ? selection.index : null
  const index = activeIndex === undefined ? internalIndex : activeIndex
  const inspected = index != null && index >= 0 && index < data.length ? index : null
  const shown = data[inspected ?? data.length - 1]
  const hasData = data.length > 0
  const projectedLabel = shown?.projected ? ' · Projected' : ''

  useEffect(() => {
    const element = wrapRef.current
    if (!element || hidden) return
    const measure = () => {
      const rect = element.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) setSize({ width: rect.width, height: rect.height })
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [hidden, hasData])

  const inspect = (next: number | null) => {
    setSelection(next === null ? null : { data, index: next })
    onInspect?.(next)
  }
  const { width, height } = size
  const pad = { top: 48, right: 12, bottom: 28, left: 48 }
  const bottom = height - pad.bottom
  const innerWidth = Math.max(1, width - pad.left - pad.right)
  const values = data.flatMap(point => reference ? [point.value, point.reference] : [point.value]).filter(finite)
  const minimum = values.length ? Math.min(...values) : 0
  const maximum = values.length ? Math.max(...values) : 1
  const padding = Math.max((maximum - minimum) * 0.2, Math.max(Math.abs(minimum), Math.abs(maximum)) * 0.025, 1)
  const low = minimum - padding, high = maximum + padding
  const times = data.map(point => Date.parse(`${point.date}T00:00:00Z`))
  const start = times[0] ?? 0, span = (times.at(-1) ?? 0) - start
  const at = (time: number) => pad.left + (span > 0 ? (time - start) / span : 0.5) * innerWidth
  const x = (i: number) => at(times[i])
  const y = (value: number) => pad.top + (1 - (value - low) / (high - low)) * (bottom - pad.top)
  const ticks = [high, (high + low) / 2, low]
  const details = hasData && !hidden && getDetails ? getDetails(inspected ?? data.length - 1) : []
  const tooltipWidth = Math.min(details.length ? 238 : 164, width)
  const tooltipLeft = inspected === null ? 0 : clamp(x(inspected) - tooltipWidth / 2, details.length > 1 ? pad.left : 0, width - tooltipWidth)
  // Use the roomier side of the plot for multi-row tooltips.
  const below = details.length > 3 && finite(shown?.value) && y(shown.value) < bottom / 2
  const first = data[0]?.value
  const change = finite(first) && first > 0 && finite(shown?.value) ? (shown.value - first) / first * 100 : null
  const seriesKey = `${data[0]?.date}:${data.at(-1)?.date}:${data.length}`
  // Calendar boundaries (days, months, years) placed by time, not by point index.
  const labels = !data.length ? [] : calendarTicks(data[0].date, data[data.length - 1].date, innerWidth)
    .map(tick => ({ key: tick.date, x: at(Date.parse(`${tick.date}T00:00:00Z`)), text: tick.label, major: tick.major }))

  const paths = (key: 'value' | 'reference', step = false) => {
    const segments: { line: string; area: string; single: number | null; projected: boolean; overlays: CurveAccent[] }[] = []
    let segment: number[] = []
    const flush = () => {
      if (!segment.length) return
      const first = segment[0], last = segment[segment.length - 1]
      const projected = key === 'value' && !!data[last].projected
      const overlays: CurveAccent[] = []
      const line = `M${x(first)} ${y(data[first][key]!)}` + segment.slice(1).map((i, offset) => {
        if (step || projected) return ` H${x(i)} V${y(data[i][key]!)}`
        const position = offset + 1
        const before = segment[Math.max(0, position - 2)], previous = segment[position - 1]
        const after = segment[Math.min(segment.length - 1, position + 1)]
        const x1 = x(previous), x2 = x(i), y1 = y(data[previous][key]!), y2 = y(data[i][key]!)
        const slope = (y2 - y1) / (x2 - x1 || 1)
        const beforeSlope = before === previous ? slope : (y1 - y(data[before][key]!)) / (x1 - x(before) || 1)
        const afterSlope = after === i ? slope : (y(data[after][key]!) - y2) / (x(after) - x2 || 1)
        // Bound the smooth Bezier controls to this interval, so the curve has
        // no invented peaks and stays horizontal at plateaus and turning points.
        const tangent1 = beforeSlope * slope <= 0 ? 0 : (beforeSlope + slope) / 2
        const tangent2 = afterSlope * slope <= 0 ? 0 : (afterSlope + slope) / 2
        const third = (x2 - x1) / 3
        const c1y = clamp(y1 + tangent1 * third, Math.min(y1, y2), Math.max(y1, y2))
        const c2y = clamp(y2 - tangent2 * third, Math.min(y1, y2), Math.max(y1, y2))
        const curve = ` C${x1 + third} ${c1y} ${x2 - third} ${c2y} ${x2} ${y2}`
        const accents = data[i].accents
        if (key === 'value' && y1 !== y2 && accents?.length) {
          const colors = accentColors(accents, color)
          if (colors) overlays.push({ index: i, ...colors, line: `M${x1} ${y1}${curve}`, x1, y1, x2, y2 })
        }
        return curve
      }).join('')
      segments.push({ line, projected, overlays, area: `${line} L${x(last)} ${bottom} L${x(first)} ${bottom} Z`, single: segment.length === 1 ? first : null })
      segment = []
    }
    data.forEach((point, i) => {
      if (!finite(point[key])) return flush()
      // Join the dashed projection to the last actual close. Keep the actual
      // curve independent of any future movement, even at its final tangent.
      if (key === 'value' && segment.length && point.projected && !data[i - 1].projected) {
        flush()
        segment.push(i - 1)
      }
      segment.push(i)
    })
    flush()
    return segments
  }

  // Inspection moves the cursor and readout without rebuilding every color stop.
  const valueSeries = useMemo(() => {
    if (hidden) return null
    return paths('value').map((path, i) => {
      const shaded = path.overlays.length > 0
      return <g key={i} strokeWidth={2}>
        <path d={path.area} fill={`url(#${uid}-fill)`} fillOpacity={shaded ? 0.115 : 0.18} />
        {shaded && <MovementFill id={`${uid}-colors-${i}`} area={path.area} moves={path.overlays}
          color={color} width={innerWidth} height={bottom - pad.top} />}
        <path d={path.line} fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={path.projected ? '5 4' : undefined} />
        {/* Follow the actual endpoints on the line, even on nearly vertical days. */}
        {path.overlays.map(({ index, line, x1, y1, x2, y2, stops }) => <g key={index}>
          <linearGradient id={`${uid}-accent-${index}`} gradientUnits="userSpaceOnUse" x1={x1} y1={y1} x2={x2} y2={y2}>
            {stops.map((stop, i) => <stop key={i} offset={stop.offset} stopColor={stop.color} />)}
          </linearGradient>
          <path data-observation={index} d={line} fill="none" stroke={`url(#${uid}-accent-${index})`} />
        </g>)}
        {path.single !== null && <circle cx={x(path.single)} cy={y(data[path.single].value!)} r={3} fill={color} />}
      </g>
    })
  }, [data, color, uid, hidden, innerWidth, bottom, low, high])

  const scrub = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (!data.length || box.width === 0) return
    // A colored stroke belongs to its closing date, even on the first half
    // of the curve. Ignore implicit touch capture while dragging across dates.
    if (event.type === 'pointerdown' || event.pointerType !== 'touch') {
      const hit = (event.target as Element).closest('[data-observation]')
      if (hit) return inspect(Number(hit.getAttribute('data-observation')))
    }
    const target = (event.clientX - box.left) * width / box.width
    let nearest = 0
    for (let i = 1; i < data.length; i++) if (Math.abs(x(i) - target) < Math.abs(x(nearest) - target)) nearest = i
    inspect(nearest)
  }

  if (hidden) return <><div className="flex flex-wrap items-start justify-between gap-3">{title && <h3 className="text-[13px] text-muted-foreground">{title}</h3>}{controls}</div><div className={cn('flex h-60 items-center justify-center text-sm text-muted-foreground', className)}>Chart hidden for privacy</div>{footer && <div className="mt-3 flex flex-wrap items-center justify-end gap-2">{footer}</div>}</>
  if (!data.length) return <div className={cn('flex h-60 items-center justify-center text-sm text-muted-foreground', className)}>No data in this period</div>

  return <div className="min-w-0">
    {showReadout && <div className="mb-4 flex flex-col items-start justify-between gap-3 min-[480px]:flex-row min-[480px]:gap-4">
      <div className="min-w-0" aria-live="polite" aria-atomic="true">
        {title && <h3 className="text-[13px] font-normal text-muted-foreground">{title}</h3>}
        <p className="mt-0.5 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{formatValue(shown.value)}</p>
        <p className="mt-1 text-xs tabular-nums sm:text-[13px]">
          {showChange && change !== null && <span className={change >= 0 ? 'easyui-chart-positive' : 'easyui-chart-negative'}>{change > 0 ? '+' : ''}{change.toFixed(1)}% </span>}
          <span className="text-muted-foreground">{inspected !== null ? fullDate(shown.date) : showChange ? `${periodLabel} · balance change` : `${fullDate(shown.date)} · latest in period`}{projectedLabel}</span>
        </p>
      </div>
      {controls}
    </div>}
    <div ref={wrapRef} className={cn('relative h-[280px] min-w-0', className)}>
      {plotLegend && inspected === null && <div className="pointer-events-none absolute inset-x-0 top-1">{plotLegend}</div>}
      <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} role="slider" tabIndex={0}
        aria-label={`${label}. Use arrow keys to inspect dates.`} aria-orientation="horizontal"
        aria-valuemin={0} aria-valuemax={data.length - 1} aria-valuenow={inspected ?? data.length - 1}
        aria-valuetext={[fullDate(shown.date), formatValue(shown.value) + projectedLabel, shown.marker,
          ...details.map(row => row.label + ' ' + row.value)].filter(Boolean).join(' · ')}
        className="block select-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ touchAction: 'pan-y', cursor: 'crosshair' }}
        onPointerMove={scrub} onPointerDown={scrub} onPointerCancel={() => inspect(null)}
        onPointerLeave={event => { if (!getDetails || event.pointerType !== 'touch') inspect(null) }}
        onBlur={() => inspect(null)} onKeyDown={event => {
          let next: number | null
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = clamp((inspected ?? data.length - 1) - 1, 0, data.length - 1)
          else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = clamp((inspected ?? data.length - 1) + 1, 0, data.length - 1)
          else if (event.key === 'Home') next = 0
          else if (event.key === 'End') next = data.length - 1
          else if (event.key === 'Escape') next = null
          else return
          event.preventDefault()
          inspect(next)
        }}>
        <defs>
          <clipPath id={`${uid}-clip`}><motion.rect key={seriesKey} x={0} y={0} height={height} initial={reduce ? false : { width: 0 }} animate={{ width }} transition={{ duration: reduce ? 0 : 1.1, ease: [0.77, 0, 0.175, 1] }} /></clipPath>
          <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <g aria-hidden="true">
          {ticks.map((value, i) => <g key={i}>
            <line x1={pad.left} x2={width - pad.right} y1={y(value)} y2={y(value)} stroke="hsl(var(--border))" strokeOpacity={0.55} />
            <text x={pad.left - 10} y={y(value)} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground text-[11px] tabular-nums">{Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value)}</text>
          </g>)}
          {labels.map(tick => <g key={tick.key}>
            {tick.major && <line x1={tick.x} x2={tick.x} y1={pad.top} y2={bottom} stroke="hsl(var(--border))" strokeDasharray="2 4" />}
            <text x={tick.x} y={height - 6} data-axis-label="x" data-major={tick.major ? '' : undefined}
              textAnchor={tick.x - pad.left < 20 ? 'start' : width - pad.right - tick.x < 20 ? 'end' : 'middle'}
              className={cn('text-[11px]', tick.major ? 'fill-foreground font-semibold' : 'fill-muted-foreground')}>{tick.text}</text>
          </g>)}
          {reference && <g data-series="reference">{paths('reference', reference.step).map((path, i) => <g key={i}>
            <path d={path.line} fill="none" stroke={reference.color} strokeWidth={1.5} strokeDasharray={reference.dashed ? '6 3' : undefined} />
            {path.single !== null && <circle cx={x(path.single)} cy={y(data[path.single].reference!)} r={2} fill={reference.color} />}
          </g>)}</g>}
          <g data-series="value" clipPath={`url(#${uid}-clip)`}>
            {valueSeries}
            {data.map((point, i) => point.marker && finite(point.value) &&
              <g key={point.date} strokeWidth={2} data-observation={point.markerColors ? i : undefined}>
                {point.markerColors && <circle cx={x(i)} cy={y(point.value)} r={9} fill="transparent" />}
                <circle cx={x(i)} cy={y(point.value)} r={4} fill="hsl(var(--card))" stroke={point.markerColors?.[0] ?? color} />
                {point.markerColors && <circle cx={x(i)} cy={y(point.value)} r={4} fill="none"
                  stroke={point.markerColors[1]} pathLength={2} strokeDasharray="1 1" />}
              </g>)}
          </g>
          {inspected !== null && <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduce ? 0 : 0.15 }} pointerEvents="none">
            <line x1={x(inspected)} x2={x(inspected)} y1={pad.top} y2={bottom} stroke={color} strokeOpacity={0.3} strokeDasharray="3 3" />
            {finite(shown.value) && !shown.markerColors && <circle cx={x(inspected)} cy={y(shown.value)} r={4.5} fill="hsl(var(--card))" stroke={color} strokeWidth={2} />}
          </motion.g>}
        </g>
      </svg>
      {showTooltip && inspected !== null && <motion.div
        className={cn('pointer-events-none absolute z-10 max-w-full [&>div]:max-w-full', below ? 'bottom-6' : details.length ? '-top-2' : 'top-0')}
        initial={{ opacity: 0, x: tooltipLeft }} animate={{ opacity: 1, x: tooltipLeft }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 42, mass: 0.6, opacity: { duration: 0.15 } }}
        style={{ width: tooltipWidth, left: 0 }}>
        <div className="rounded-lg border border-border bg-card px-2.5 py-1.5 shadow-sm">
          {(!showReadout || !details.length) && <>
            <p className="text-[11px] text-muted-foreground">{fullDate(shown.date)}{projectedLabel}</p>
            <p className="text-sm font-medium tabular-nums" style={{ color }}>{formatValue(shown.value)}</p>
          </>}
          {details.length > 0 && <dl className="space-y-0.5 text-xs tabular-nums">
            {details.map(row => <div key={row.label} className={cn('flex flex-wrap items-baseline justify-between gap-x-2', !row.color && 'border-t border-border pt-0.5')}>
              <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
                {row.color && <span className="size-1.5 rounded-full" style={{ background: row.color }} />}{row.label}
              </dt>
              <dd className="ml-auto font-medium">{row.value}</dd>
            </div>)}
          </dl>}
        </div>
      </motion.div>}
    </div>
    {(reference || footer) && <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      {reference && <div className="flex flex-wrap gap-x-5 gap-y-1 px-2 text-xs text-muted-foreground sm:px-0">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: color }} />{label}</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t" style={{ borderColor: reference.color, borderStyle: reference.dashed ? 'dashed' : 'solid' }} />{reference.label}</span>
      </div>}
      {footer && <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{footer}</div>}
    </div>}
  </div>
}
