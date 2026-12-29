import { usePlotArea, useYAxisDomain } from 'recharts'
import { balanceControls, curveCommand, type ChartCoordinate } from '../common/balance-curve'
import { EventSegment, type EventDay } from './ForecastEvents'

type PlotPoint = ChartCoordinate & { payload: { timestamp: number; range?: [number, number] } }
type LinePoint = { x: number | null; y: number | null; payload: PlotPoint['payload'] }

function segments(points: PlotPoint[]) {
  return points.slice(1).map((to, index) => {
    const from = points[index]
    const controls = balanceControls(from, to, points[index - 1], points[index + 2])
    return { from, to, controls, command: curveCommand(...controls, to) }
  })
}

function rangeEdge(points: PlotPoint[], center: ReturnType<typeof segments>, key: 0 | 1, scale: (value: number) => number) {
  const edge = points.map(point => ({ ...point, y: scale(point.payload.range![key]) }))
  // Both boundaries share the center curve's x coordinates. Keeping their
  // controls on the correct side guarantees containment between observations,
  // even when the interval narrows sharply. SVG y increases downwards.
  const bound = key === 0 ? Math.max : Math.min
  const path = segments(edge).map(({ from, to, controls }, i) => {
    const [a, b] = controls.map((control, j) => ({ x: control.x, y: bound(control.y, center[i].controls[j].y) }))
    return key === 0 ? curveCommand(b, a, from) : curveCommand(a, b, to)
  })
  const start = key === 0 ? edge[edge.length - 1] : edge[0]
  return `${start.x} ${start.y}` + (key === 0 ? path.reverse() : path).join('')
}

// Recharts supplies scaled coordinates for each close. The event strokes use
// the very same path commands as the underlying series, including on resize.
export function OutlookCurve({ points = [], stroke, fillId, events }: {
  points?: readonly LinePoint[]
  stroke?: string
  fillId?: string
  events?: {
    days: EventDay[]; selected: number; onSelect: (index: number) => void; onHover: (day?: EventDay) => void
  }
}) {
  const plot = usePlotArea()
  const domain = useYAxisDomain()
  if (!plot || !domain || typeof domain[0] !== 'number' || typeof domain[1] !== 'number') return null
  const [low, high] = domain
  const scale = (value: number) => plot.y + (high - value) * plot.height / (high - low)
  const runs: PlotPoint[][] = []
  let run: PlotPoint[] | undefined
  for (const point of points) {
    if (point.x == null || point.y == null) {
      run = undefined
      continue
    }
    if (!run) {
      run = []
      runs.push(run)
    }
    run.push({ x: point.x, y: point.y, payload: point.payload })
  }
  return <g fill="none" strokeLinejoin="round">
    {runs.map(series => {
      const first = series[0]
      const last = series[series.length - 1]
      const curves = segments(series)
      const line = `M${first.x} ${first.y}` + curves.map(curve => curve.command).join('')
      const bottom = plot.y + plot.height
      const range = events && series.every(point => point.payload.range)
        ? 'M' + rangeEdge(series, curves, 1, scale) + ' L' + rangeEdge(series, curves, 0, scale) + ' Z'
        : undefined
      const highlights = events?.days.map(day => curves.find(({ to }) => to.payload.timestamp === day.timestamp))
      return <g key={first.payload.timestamp}>
        {fillId && <path d={`${line} L${last.x} ${bottom} L${first.x} ${bottom} Z`} fill={`url(#${fillId})`} />}
        {range && <path data-forecast-range="" d={range} fill={stroke} fillOpacity={0.2} stroke={stroke} strokeOpacity={0.36} strokeWidth={1} />}
        <path d={line} stroke={stroke} strokeWidth={2} pointerEvents="none" />
        {events && highlights?.map((curve, index) => {
          if (!curve) return null
          const day = events.days[index]
          return <EventSegment key={day.timestamp} day={day} from={curve.from} to={curve.to} command={curve.command}
            previousEnd={highlights[index - 1]?.to.x} nextStart={highlights[index + 1]?.from.x}
            selected={index === events.selected} onSelect={() => events.onSelect(index)} onHover={events.onHover} />
        })}
      </g>
    })}
  </g>
}
