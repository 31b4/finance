export type ChartCoordinate = { x: number; y: number }

// Bound each Bézier control to the interval between closes. This keeps
// plateaus and turning points horizontal without inventing higher peaks.
export function balanceControls(from: ChartCoordinate, to: ChartCoordinate, before = from, after = to) {
  const slope = (to.y - from.y) / (to.x - from.x || 1)
  const beforeSlope = before === from ? slope : (from.y - before.y) / (from.x - before.x || 1)
  const afterSlope = after === to ? slope : (after.y - to.y) / (after.x - to.x || 1)
  const tangent1 = beforeSlope * slope <= 0 ? 0 : (beforeSlope + slope) / 2
  const tangent2 = afterSlope * slope <= 0 ? 0 : (afterSlope + slope) / 2
  const third = (to.x - from.x) / 3
  const bound = (y: number) => Math.min(Math.max(y, Math.min(from.y, to.y)), Math.max(from.y, to.y))
  return [
    { x: from.x + third, y: bound(from.y + tangent1 * third) },
    { x: to.x - third, y: bound(to.y - tangent2 * third) },
  ] as const
}

export function curveCommand(first: ChartCoordinate, second: ChartCoordinate, to: ChartCoordinate) {
  return ` C${first.x} ${first.y} ${second.x} ${second.y} ${to.x} ${to.y}`
}
