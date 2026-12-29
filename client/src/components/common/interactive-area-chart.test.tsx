import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { InteractiveAreaChart } from './interactive-area-chart'
import type { AreaChartPoint } from './interactive-area-chart'

const points: AreaChartPoint[] = [
  { date: '2026-10-01', value: -100, reference: -120 },
  { date: '2026-10-02', value: null, reference: null },
  { date: '2026-10-10', value: 0, reference: -50 },
  { date: '2026-10-11', value: 200, reference: 100 },
]
const money = (value: number | null) => value === null ? 'Unavailable' : `${value} EUR`
const props = { data: points, label: 'Cash balance', formatValue: money, showReadout: true }

describe('InteractiveAreaChart', () => {
  it('reads original observations by keyboard, including gaps and zero, and resets on Escape', () => {
    render(<InteractiveAreaChart {...props} />)
    const slider = screen.getByRole('slider')
    expect(slider).toHaveAttribute('aria-valuetext', 'Oct 11, 2026 · 200 EUR')
    fireEvent.keyDown(slider, { key: 'Home' })
    expect(slider).toHaveAttribute('aria-valuetext', 'Oct 1, 2026 · -100 EUR')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(slider).toHaveAttribute('aria-valuetext', 'Oct 2, 2026 · Unavailable')
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(slider).toHaveAttribute('aria-valuetext', 'Oct 10, 2026 · 0 EUR')
    fireEvent.keyDown(slider, { key: 'End' })
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(slider).toHaveAttribute('aria-valuenow', '3')
    fireEvent.keyDown(slider, { key: 'Escape' })
    expect(screen.getByText('Oct 11, 2026 · latest in period')).toBeVisible()
  })

  it('snaps pointer and touch inspection to the nearest real date on an irregular time axis', () => {
    const inspect = vi.fn()
    render(<InteractiveAreaChart {...props} onInspect={inspect} />)
    const slider = screen.getByRole('slider')
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 640, bottom: 240, width: 640, height: 240, toJSON: () => ({}) })
    // jsdom does not implement PointerEvent; use MouseEvent's coordinate support.
    const event = new MouseEvent('pointermove', { bubbles: true, clientX: 115 })
    fireEvent(slider, event)
    expect(inspect).toHaveBeenLastCalledWith(1)
    expect(slider).toHaveAttribute('aria-valuetext', 'Oct 2, 2026 · Unavailable')
    fireEvent(slider, new MouseEvent('pointerdown', { bubbles: true, clientX: 628 }))
    expect(inspect).toHaveBeenLastCalledWith(3)
    fireEvent.pointerCancel(slider)
    expect(inspect).toHaveBeenLastCalledWith(null)
  })

  it('breaks both paths at missing observations and keeps the reference stepped', () => {
    const { container } = render(<InteractiveAreaChart {...props} reference={{ label: 'Net invested', color: 'gray', step: true, dashed: true }} />)
    const primary = container.querySelector('[data-series=value]')!
    expect(primary.querySelectorAll('path[fill=none]')).toHaveLength(2)
    expect(primary.querySelectorAll('circle')).toHaveLength(1)
    const lines = container.querySelectorAll('[data-series=reference] path')
    expect(lines).toHaveLength(2)
    expect(lines[1].getAttribute('d')).toContain(' H')
    expect(lines[1]).toHaveAttribute('stroke-dasharray', '6 3')
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
  })

  it('blends weighted accents along the original curve even for a subpixel-wide day', () => {
    const data = [
      { date: '2023-01-01', value: 500 },
      { date: '2026-10-10', value: 400 },
      { date: '2026-10-11', value: 100 },
      { date: '2026-10-12', value: 110 },
    ]
    const { container, rerender } = render(<InteractiveAreaChart {...props} color="blue" data={data} />)
    const primary = container.querySelector('[data-series=value]')!
    const original = primary.querySelector('path[fill=none]')!.getAttribute('d')!
    const [, before, drop] = original.split(' C')
    const [x1, y1] = before.split(' ').slice(-2).map(Number)
    const [x2, y2] = drop.split(' ').slice(-2).map(Number)
    expect(x2 - x1).toBeLessThan(1)
    const accents = [{ color: 'red', weight: 200 }, { color: 'gold', weight: 100 }]
    rerender(<InteractiveAreaChart {...props} color="blue" data={data.map((point, i) => i === 2 ? { ...point, accents } : point)} />)
    const [base, overlay] = primary.querySelectorAll('path[fill=none]')
    expect(base).toHaveAttribute('d', original)
    expect(overlay).toHaveAttribute('d', `M${x1} ${y1} C${drop}`)
    const gradient = overlay.parentElement!.querySelector('linearGradient')!
    expect(overlay).toHaveAttribute('stroke', `url(#${gradient.id})`)
    expect(gradient).toHaveAttribute('gradientUnits', 'userSpaceOnUse')
    expect(['x1', 'y1', 'x2', 'y2'].map(key => Number(gradient.getAttribute(key)))).toEqual([x1, y1, x2, y2])
    const stops = [...gradient.querySelectorAll('stop')]
    expect(stops.map(stop => stop.getAttribute('stop-color'))).toEqual(['blue', 'red', 'red', 'gold', 'gold', 'blue'])
    const offsets = stops.map(stop => Number(stop.getAttribute('offset')))
    expect(offsets.every((offset, i) => !i || offset > offsets[i - 1])).toBe(true)
    expect((offsets[2] + offsets[3]) / 2).toBeCloseTo(2 / 3)

    const [red, gold] = primary.querySelectorAll('ellipse')
    const hues = primary.querySelectorAll('radialGradient')
    expect([...hues].map(hue => hue.firstElementChild!.getAttribute('stop-color'))).toEqual(['red', 'gold'])
    expect(red).toHaveAttribute('fill', `url(#${hues[0].id})`)
    expect(gold).toHaveAttribute('fill', `url(#${hues[1].id})`)
    expect(Number(red.getAttribute('cy'))).toBeLessThan(Number(gold.getAttribute('cy')))
    expect(Number(gold.getAttribute('rx'))).toBeGreaterThan(1)
    const area = (spot: Element) => Number(spot.getAttribute('rx')) * Number(spot.getAttribute('ry'))
    expect(area(red) / area(gold)).toBeCloseTo(2)
  })

  it('clips the dotted fill to each actual area and fades the dots out at the baseline', () => {
    const accents = [{ color: 'red', weight: 2 }, { color: 'gold', weight: 1 }]
    const data = [200, 150, 100, null, 200, 125, 100].map((value, i) => ({
      date: '2026-10-0' + (i + 1), value, accents, projected: i === 6,
    }))
    const { container, rerender } = render(<InteractiveAreaChart {...props} data={data} />)
    const layers = container.querySelectorAll('[data-series=value] g[pointer-events=none]')
    expect(layers).toHaveLength(2)
    for (const [i, layer] of layers.entries()) {
      const shape = layer.querySelector('mask path')!
      const area = layer.parentElement!.querySelector('path')!
      expect(shape).toHaveAttribute('d', area.getAttribute('d'))
      expect(layer.querySelector('g[mask]')).toHaveAttribute('mask', `url(#${shape.parentElement!.id})`)
      const pattern = layer.querySelector('pattern')!
      expect(pattern.querySelectorAll('circle')).toHaveLength(1)
      expect(layer.querySelector('mask rect')).toHaveAttribute('fill', `url(#${pattern.id})`)
      const fade = layer.querySelector('linearGradient')!
      expect(shape).toHaveAttribute('fill', `url(#${fade.id})`)
      expect(fade).toHaveAttribute('y1', '0')
      expect(fade).toHaveAttribute('y2', '1')
      expect(fade.lastElementChild).toHaveAttribute('stop-opacity', '0')
      expect(layer.querySelectorAll('radialGradient')).toHaveLength(2)
      expect(layer.querySelectorAll('ellipse')).toHaveLength(i === 0 ? 4 : 2)
    }
    expect(container.querySelector('path[stroke-dasharray="5 4"]')!.parentElement!.querySelector('pattern')).toBeNull()
    rerender(<InteractiveAreaChart {...props} />)
    expect(container.querySelector('pattern, mask, ellipse')).toBeNull()
  })

  it('keeps ordinary transfer shares neutral and softens tightly spaced highlights', () => {
    const accents = [{ color: 'green', weight: 1 }, { color: 'blue', weight: 1 }]
    const data = Array.from({ length: 31 }, (_, i) => ({
      date: `2026-10-${String(i + 1).padStart(2, '0')}`, value: i, accents,
    }))
    const { container, rerender } = render(<InteractiveAreaChart {...props} color="blue" data={data.slice(0, 2)} />)
    const size = () => Number(container.querySelector('ellipse')!.getAttribute('rx'))
    const sparse = size()
    rerender(<InteractiveAreaChart {...props} color="blue" data={data} />)
    expect(container.querySelectorAll('ellipse')).toHaveLength(30)
    expect(container.querySelectorAll('pattern')).toHaveLength(1)
    expect(container.querySelectorAll('radialGradient')).toHaveLength(1)
    expect(container.querySelector('radialGradient stop')).toHaveAttribute('stop-color', 'green')
    expect(size()).toBeLessThan(sparse)
    rerender(<InteractiveAreaChart {...props} color="blue" data={data} hidden />)
    expect(container.querySelector('svg')).toBeNull()
  })

  it('only accents actual moves and preserves gaps, flat closes, trend and projections', () => {
    const accents = [{ color: 'green', weight: 1 }]
    const data = [
      ...points,
      { date: '2026-10-12', value: 200, reference: 110 },
      { date: '2026-10-13', value: 250, reference: 120, projected: true },
    ].map(point => ({ ...point, accents }))
    const { container } = render(<InteractiveAreaChart {...props} data={data} reference={{ label: 'Trend', color: 'gray' }} />)
    expect(container.querySelectorAll('path[data-observation]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-series=value] ellipse')).toHaveLength(1)
    expect(container.querySelectorAll('[data-series=value] path[stroke-dasharray="5 4"]')).toHaveLength(1)
    expect(container.querySelectorAll('[data-series=reference] path[stroke=gray]')).toHaveLength(2)
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
  })

  it('removes values, chart geometry and accessible financial labels in privacy mode', () => {
    const { container, rerender } = render(<InteractiveAreaChart {...props} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'Home' })
    rerender(<InteractiveAreaChart {...props} hidden />)
    expect(screen.getByText('Chart hidden for privacy')).toBeVisible()
    expect(container.querySelector('svg')).toBeNull()
    expect(container).not.toHaveTextContent('EUR')
    expect(screen.queryByRole('slider')).not.toBeInTheDocument()
  })

  it('handles single-point, flat, negative and empty datasets without invalid geometry', () => {
    const { container, rerender } = render(<InteractiveAreaChart {...props} data={[points[0]]} />)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuemax', '0')
    expect(container.querySelector('[data-series=value] circle')).toBeInTheDocument()
    rerender(<InteractiveAreaChart {...props} data={[points[0], { ...points[0], date: '2026-10-02' }]} />)
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
    rerender(<InteractiveAreaChart {...props} data={[]} />)
    expect(screen.getByText('No data in this period')).toBeVisible()
  })

  it('clears inspection when the data is replaced and gives simultaneous charts unique gradients', () => {
    const { container, rerender } = render(<InteractiveAreaChart {...props} />)
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'Home' })
    rerender(<InteractiveAreaChart {...props} data={[{ date: '2026-11-01', value: 500 }]} />)
    expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Nov 1, 2026 · 500 EUR')
    rerender(<><section aria-label="first"><InteractiveAreaChart {...props} /></section><InteractiveAreaChart {...props} /></>)
    const ids = [...container.querySelectorAll('linearGradient')].map(element => element.id)
    expect(new Set(ids).size).toBe(2)
    expect(within(screen.getByRole('region', { name: 'first' })).getByRole('slider')).toBeVisible()
  })
})

it('draws a smooth curve without overshooting adjacent observations at plateaus or sharp changes', () => {
  const values = [0, 0, 100, 100, -100, 25]
  const data = values.map((value, i) => ({ date: `2026-10-${String(i + 1).padStart(2, '0')}`, value }))
  const { container } = render(<InteractiveAreaChart {...props} data={data} />)
  const path = container.querySelector('[data-series=value] path[fill=none]')!.getAttribute('d')!
  const [move, ...curves] = path.split(' C')
  expect(curves).toHaveLength(values.length - 1)
  let previous = move.slice(1).split(' ').map(Number)
  for (const command of curves) {
    const [x1, y1, x2, y2, x, y] = command.split(' ').map(Number)
    for (let t = 0; t <= 1; t += 0.05) {
      const sampleX = (1-t)**3 * previous[0] + 3*(1-t)**2*t*x1 + 3*(1-t)*t*t*x2 + t**3*x
      const sampleY = (1-t)**3 * previous[1] + 3*(1-t)**2*t*y1 + 3*(1-t)*t*t*y2 + t**3*y
      expect(sampleX).toBeGreaterThanOrEqual(previous[0] - 0.001)
      expect(sampleX).toBeLessThanOrEqual(x + 0.001)
      expect(sampleY).toBeGreaterThanOrEqual(Math.min(previous[1], y) - 0.001)
      expect(sampleY).toBeLessThanOrEqual(Math.max(previous[1], y) + 0.001)
    }
    previous = [x, y]
  }
})

it('does not invent percentage changes for an unknown, zero or negative opening balance', () => {
  const { container, rerender } = render(<InteractiveAreaChart {...props} data={[points[1], points[3]]} showChange />)
  expect(container).not.toHaveTextContent('%')
  for (const first of [0, -100]) {
    rerender(<InteractiveAreaChart {...props} data={[{ ...points[0], value: first }, points[3]]} showChange />)
    expect(container).not.toHaveTextContent('%')
  }
  rerender(<InteractiveAreaChart {...props} data={[{ ...points[0], value: 100 }, points[3]]} showChange />)
  expect(container).toHaveTextContent('+100.0%')
  rerender(<InteractiveAreaChart {...props} hidden showChange title="Cash balance" controls={<button>1M</button>} />)
  expect(screen.getByRole('heading', { name: 'Cash balance' })).toBeVisible()
  expect(screen.getByRole('button', { name: '1M' })).toBeVisible()
  expect(container).not.toHaveTextContent('%')
  expect(container).not.toHaveTextContent('EUR')
})

it('labels the axis on calendar boundaries and emphasizes years among months', () => {
  const data = ['2024-10-27', '2025-06-01', '2026-10-27'].map((date, index) => ({ date, value: index }))
  const { container } = render(<InteractiveAreaChart {...props} data={data} />)
  const labels = [...container.querySelectorAll('[data-axis-label="x"]')]
  expect(labels.map(label => label.textContent)).toEqual(['2025', 'Apr', 'Jul', 'Oct', '2026', 'Apr', 'Jul', 'Oct'])
  expect(labels.filter(label => label.hasAttribute('data-major')).map(label => label.textContent)).toEqual(['2025', '2026'])
  expect(labels.find(label => label.textContent === '2025')).toHaveClass('fill-foreground', 'font-semibold')
})

it('uses a dashed step from the final posted close and identifies projected readouts', () => {
  const data = [
    { date: '2026-10-01', value: 100 },
    { date: '2026-10-02', value: 120 },
    { date: '2026-10-03', value: 95, projected: true },
  ]
  const { container } = render(<InteractiveAreaChart {...props} data={data} />)
  const lines = container.querySelectorAll('[data-series=value] path[fill=none]')
  expect(lines).toHaveLength(2)
  expect(lines[0]).not.toHaveAttribute('stroke-dasharray')
  expect(lines[1]).toHaveAttribute('stroke-dasharray', '5 4')
  expect(lines[1].getAttribute('d')).toMatch(/ H.* V/)
  const slider = screen.getByRole('slider')
  expect(slider).toHaveAttribute('aria-valuetext', 'Oct 3, 2026 · 95 EUR · Projected')
  fireEvent.keyDown(slider, { key: 'ArrowLeft' })
  expect(slider).toHaveAttribute('aria-valuetext', 'Oct 2, 2026 · 120 EUR')
})
