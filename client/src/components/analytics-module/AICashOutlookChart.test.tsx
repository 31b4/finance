import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AICashOutlookChart } from './AICashOutlookChart'
import type { FinancialOutlookSnapshot } from './types'

const privacy = vi.hoisted(() => ({ mode: 'visible', tooltip: null as object | null }))
vi.mock('../../context/PrivacyContext', () => ({ usePrivacy: () => ({ privacyMode: privacy.mode }) }))
vi.mock('recharts', async () => {
  const React = await import('react')
  const Data = React.createContext<Record<string, unknown>[]>([])
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    ComposedChart: ({ data, children }: { data: Array<{ label: string; actual?: number }>; children: React.ReactNode }) => (
      <Data.Provider value={data}><div data-testid="forecast-chart" data-points={JSON.stringify(data)} data-first-date={data[0]?.label} data-first-balance={data[0]?.actual} data-last-date={data.at(-1)?.label} data-anchor-balance={data.find(point => point.label === 'Jun 28, 2026')?.actual}>{children}</div></Data.Provider>
    ),
    usePlotArea: () => ({ x: 0, y: 0, width: 600, height: 500 }),
    useYAxisDomain: () => [0, 500],
    Line: function Line({ dataKey, shape, stroke }: {
      dataKey: string; shape: React.ReactElement<{ points: unknown; stroke: string }>; stroke: string
    }) {
      const points = React.useContext(Data).map((payload, x) => {
        const value = payload[dataKey]
        return { x, y: typeof value === 'number' ? 500 - value : null, payload }
      })
      return <svg>{React.cloneElement(shape, { points, stroke })}</svg>
    },
    ReferenceLine: ({ label, strokeDasharray }: { label: { value: string }; strokeDasharray: string }) =>
      <span data-dash={strokeDasharray}>{label.value}</span>,
    CartesianGrid: () => null, XAxis: () => null,
    YAxis: ({ tickFormatter }: { tickFormatter: (value: number) => string }) => <span data-testid="cash-axis">{tickFormatter(-1_200_000)}</span>,
    Tooltip: ({ content }: { content: (props: { active: boolean; payload: Array<{ payload: object }> }) => React.ReactNode }) => privacy.tooltip ? content({ active: true, payload: [{ payload: privacy.tooltip }] }) : null,
  }
})

function snapshot(generationDate: string, extended = true): FinancialOutlookSnapshot {
  const date = new Date(`${generationDate}T00:00:00Z`)
  const history = Array.from({ length: 90 }, (_, index) => ({
    date: new Date(date.getTime() - (89 - index) * 86_400_000).toISOString().slice(0, 10), balance: 1000,
  }))
  const yearStart = `${Number(generationDate.slice(0, 4)) - 1}${generationDate.slice(4)}`
  return {
    id: generationDate,
    source_queried_at: `${generationDate}T12:00:00.000Z`,
    cash_balance_history: history,
    cash_balance_history_year: extended ? [{ date: yearStart, balance: 800 }, ...history] : [],
    cash_balance_history_alltime: extended ? [{ date: '2020-01-01', balance: 300 }, ...history] : [],
    cash_balance_path: Array.from({ length: 91 }, (_, day) => ({ day, low: 1000, expected: 1000, high: 1000 })),
  } as FinancialOutlookSnapshot
}

const props = { transactions: [], accounts: [], convertToHuf: (value: number) => value, actualDataReady: true }

afterEach(() => {
  vi.useRealTimers()
  privacy.mode = 'visible'
  privacy.tooltip = null
})

describe('AICashOutlookChart history ranges', () => {
  it('switches to 30-day history while preserving the full forecast and bounded ranges', () => {
    const report = snapshot('2026-09-25')
    report.cash_balance_path[7] = { day: 7, low: -100, expected: 200, high: 500 }
    const saved = JSON.stringify(report)
    render(<AICashOutlookChart snapshot={report} {...props} />)
    fireEvent.click(screen.getByRole('radio', { name: '30 days' }))
    expect(screen.getByRole('radio', { name: '30 days' })).toBeChecked()
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Aug 27, 2026')
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-last-date', 'Dec 24, 2026')
    const data = JSON.parse(screen.getByTestId('forecast-chart').getAttribute('data-points')!)
    expect(data.find((point: { label: string }) => point.label === 'Oct 2, 2026').range).toEqual([-100, 500])
    expect(JSON.stringify(report)).toBe(saved)
    fireEvent.click(screen.getByRole('radio', { name: '90 days' }))
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Jun 28, 2026')
  })

  it('masks forecast tooltip amounts and chart axes in hidden privacy mode', () => {
    privacy.tooltip = { label: 'Oct 2, 2026', actualSinceGeneration: 12500, expected: 12345, range: [11234, 14567] }
    const { rerender } = render(<AICashOutlookChart snapshot={snapshot('2026-09-25')} {...props} />)
    expect(screen.getByText(/12\s345 HUF/)).toBeInTheDocument()
    expect(screen.getByText(/12\s500 HUF/)).toBeInTheDocument()
    expect(screen.getByTestId('cash-axis')).toHaveTextContent('-1.2M')
    privacy.mode = 'hidden'
    rerender(<AICashOutlookChart snapshot={snapshot('2026-09-25')} {...props} />)
    expect(screen.queryByText(/12\s345 HUF/)).not.toBeInTheDocument()
    expect(screen.queryByText(/12\s500 HUF/)).not.toBeInTheDocument()
    expect(screen.queryByText(/11\s234/)).not.toBeInTheDocument()
    expect(screen.queryByText(/14\s567/)).not.toBeInTheDocument()
    expect(screen.getByTestId('cash-axis')).toHaveTextContent('••••')
  })

  it('retains daily spikes in all-time history and prefers saved daily values to monthly samples', () => {
    const report = snapshot('2026-09-25')
    report.cash_balance_history_year = [
      { date: '2025-09-25', balance: 800 },
      { date: '2026-04-10', balance: 3000 },
      { date: '2026-04-11', balance: 1500 },
      { date: '2026-04-30', balance: 1200 },
      ...report.cash_balance_history,
    ]
    report.cash_balance_history_alltime = [
      { date: '2020-01-01', balance: 300 },
      { date: '2026-04-30', balance: 1199 },
      { date: '2026-09-25', balance: 999 },
    ]
    const saved = JSON.stringify(report)
    render(<AICashOutlookChart snapshot={report} {...props} />)
    fireEvent.click(screen.getByRole('radio', { name: '1 year' }))
    const year = JSON.parse(screen.getByTestId('forecast-chart').getAttribute('data-points')!)
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }))
    const all = JSON.parse(screen.getByTestId('forecast-chart').getAttribute('data-points')!)
    expect(all.filter((point: { timestamp: number }) => point.timestamp >= year[0].timestamp)).toEqual(year)
    expect(all.find((point: { label: string }) => point.label === 'Apr 10, 2026').actual).toBe(3000)
    expect(all.find((point: { label: string }) => point.label === 'Sep 25, 2026')).toMatchObject({ actual: 1000, expected: 1000 })
    expect(screen.getByText(/uses saved monthly balances/)).toBeInTheDocument()
    expect(JSON.stringify(report)).toBe(saved)
  })

  it('uses only daily points when all available history fits within the saved year', () => {
    const report = snapshot('2026-09-25')
    report.cash_balance_history_alltime = [{ date: '2026-06-30', balance: 900 }, { date: '2026-09-25', balance: 1000 }]
    report.cash_balance_history_year = report.cash_balance_history
    render(<AICashOutlookChart snapshot={report} {...props} />)
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }))
    expect(screen.queryByText(/uses saved monthly balances/)).not.toBeInTheDocument()
    const all = JSON.parse(screen.getByTestId('forecast-chart').getAttribute('data-points')!)
    expect(all.filter((point: { actual?: number }) => point.actual !== undefined)).toHaveLength(88)
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Jun 30, 2026')
    expect(all.find((point: { label: string }) => point.label === 'Jun 30, 2026').actual).toBe(1000)
  })

  it('switches history ranges and anchors the projection to the selected forecast', () => {
    const { rerender } = render(<AICashOutlookChart snapshot={snapshot('2026-09-25')} {...props} />)
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Jun 28, 2026')
    fireEvent.click(screen.getByRole('radio', { name: '1 year' }))
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Sep 25, 2025')
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }))
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Jan 1, 2020')
    rerender(<AICashOutlookChart snapshot={snapshot('2026-08-20')} {...props} />)
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-last-date', 'Nov 18, 2026')
  })

  it('reconstructs available older history from an older forecast without requiring 12 full months', () => {
    const transactions = [
      { id: 'older-cash', account_id: 'cash', date: '2025-10-20', amount: 100, status: 'posted' as const },
      { id: 'income', account_id: 'cash', date: '2026-03-01', amount: 200, status: 'posted' as const },
      { id: 'future', account_id: 'cash', date: '2026-10-01', amount: 500, status: 'posted' as const },
      { id: 'pending', account_id: 'cash', date: '2026-02-01', amount: 900, status: 'pending' as const },
      { id: 'missing-fx', account_id: 'eur', date: '2025-01-01', amount: 300, status: 'posted' as const },
    ]
    render(<AICashOutlookChart {...props} snapshot={snapshot('2026-09-25', false)} transactions={transactions} accounts={[{ id: 'cash', name: 'Cash', type: 'checking', balance: 1300, currency: 'HUF' }, { id: 'eur', name: 'EUR cash', type: 'checking', balance: 300, currency: 'EUR' }]} convertToHuf={(value, id) => id === 'cash' ? value : null} />)
    fireEvent.click(screen.getByRole('radio', { name: '1 year' }))
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Oct 20, 2025')
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-balance', '800')
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-anchor-balance', '1000')
    expect(screen.getByText(/reconstructed using current transactions/)).toBeInTheDocument()
    expect(screen.getByText(/their earlier movements are excluded/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }))
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Oct 20, 2025')
  })

  it('uses forecast day zero when a legacy snapshot has no saved actual history', () => {
    const legacy = snapshot('2026-09-25', false)
    legacy.cash_balance_history = []
    render(<AICashOutlookChart {...props} snapshot={legacy} transactions={[
      { id: 'income', account_id: 'cash', date: '2025-10-20', amount: 200, status: 'posted' },
      { id: 'later', account_id: 'cash', date: '2026-10-01', amount: 500, status: 'posted' },
    ]} accounts={[{ id: 'cash', name: 'Cash', type: 'checking', balance: 1700, currency: 'HUF' }]} convertToHuf={value => value} />)
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }))
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-date', 'Oct 20, 2025')
    expect(screen.getByTestId('forecast-chart')).toHaveAttribute('data-first-balance', '1000')
  })

  it('overlays posted cash in every range through the viewer’s today', () => {
    vi.setSystemTime(new Date(2026, 9, 1, 0, 30))
    const report = snapshot('2026-09-26')
    const saved = JSON.stringify(report)
    const date = '2026-09-28'
    render(<AICashOutlookChart {...props}
      snapshot={report}
      accounts={[
        { id: 'cash', name: 'Cash', type: 'checking', balance: 900, currency: 'HUF' },
        { id: 'eur', name: 'EUR', type: 'checking', balance: 2, currency: 'EUR' },
        { id: 'investment', name: 'Investment', type: 'investment', balance: 20, currency: 'EUR' },
        { id: 'excluded', name: 'Excluded', type: 'checking', balance: 1000, currency: 'HUF', exclude_from_cash_balance: true },
      ]}
      transactions={[
        { id: 'transfer-out', account_id: 'cash', date, amount: -300, linked_transaction_id: 'transfer-in', status: 'posted' },
        { id: 'transfer-in', account_id: 'eur', date, amount: 1, linked_transaction_id: 'transfer-out', status: 'posted' },
        { id: 'today', account_id: 'cash', date: '2026-10-01', amount: 200, status: 'posted' },
        { id: 'pending', account_id: 'cash', date, amount: 900, status: 'pending' },
        { id: 'cancelled', account_id: 'cash', date, amount: 900, status: 'cancelled' },
        { id: 'future', account_id: 'cash', date: '2026-10-02', amount: 900, status: 'posted' },
        { id: 'investment', account_id: 'investment', date, amount: 900, status: 'posted' },
        { id: 'excluded', account_id: 'excluded', date, amount: 900, status: 'posted' },
      ]}
      convertToHuf={(value, id) => id === 'eur' ? value * 400 : value} />)

    for (const [range, start] of [
      ['30 days', 'Aug 28, 2026'], ['90 days', 'Jun 29, 2026'], ['1 year', 'Sep 26, 2025'], ['All time', 'Jan 1, 2020'],
    ]) {
      fireEvent.click(screen.getByRole('radio', { name: range }))
      const chart = screen.getByTestId('forecast-chart')
      expect(chart).toHaveAttribute('data-first-date', start)
      expect(chart).toHaveAttribute('data-last-date', 'Dec 25, 2026')
      const points = JSON.parse(chart.getAttribute('data-points')!)
      expect(points.filter((point: { actualSinceGeneration?: number }) => point.actualSinceGeneration !== undefined))
        .toEqual([
          ['Sep 26, 2026', 1400], ['Sep 27, 2026', 1400], ['Sep 28, 2026', 1500],
          ['Sep 29, 2026', 1500], ['Sep 30, 2026', 1500], ['Oct 1, 2026', 1700],
        ].map(([label, actualSinceGeneration]) => expect.objectContaining({ label, actualSinceGeneration, expected: 1000 })))
      expect(screen.getByText('Generated')).toHaveAttribute('data-dash', '4 4')
      expect(screen.getByText('Today')).toHaveAttribute('data-dash', '4 4')
      expect(screen.getByText('Actual since generation')).toBeInTheDocument()
    }
    expect(JSON.stringify(report)).toBe(saved)
  })

  it('rewinds movements beyond expired forecasts and keeps Today outside the chart', () => {
    vi.setSystemTime(new Date(2026, 11, 26, 12))
    render(<AICashOutlookChart {...props} snapshot={snapshot('2026-09-26')}
      accounts={[{ id: 'cash', name: 'Cash', type: 'checking', balance: 1300, currency: 'HUF' }]}
      transactions={[{ id: 'after-horizon', account_id: 'cash', date: '2026-12-26', amount: 300, status: 'posted' }]} />)
    const points = JSON.parse(screen.getByTestId('forecast-chart').getAttribute('data-points')!)
    expect(points.at(-1)).toMatchObject({ label: 'Dec 25, 2026', actualSinceGeneration: 1000 })
    expect(screen.queryByText('Today')).not.toBeInTheDocument()
  })

  it('shares one marker on generation day and waits for complete actual data on later days', () => {
    vi.setSystemTime(new Date(2026, 8, 26, 12))
    const report = snapshot('2026-09-26')
    const accounts = [{ id: 'eur', name: 'EUR', type: 'checking', balance: 2, currency: 'EUR' }]
    const { rerender } = render(<AICashOutlookChart {...props} snapshot={report} accounts={accounts} />)
    expect(screen.getByText('Today')).toBeInTheDocument()
    expect(screen.queryByText('Generated')).not.toBeInTheDocument()
    expect(screen.queryByText('Actual since generation')).not.toBeInTheDocument()

    vi.setSystemTime(new Date(2026, 8, 27, 12))
    rerender(<AICashOutlookChart {...props} snapshot={report} accounts={accounts} actualDataReady={false} />)
    expect(screen.getByText('Today')).toBeInTheDocument()
    expect(screen.getByText('Generated')).toBeInTheDocument()
    expect(screen.queryByText('Actual since generation')).not.toBeInTheDocument()

    rerender(<AICashOutlookChart {...props} snapshot={report} accounts={accounts} convertToHuf={() => null} />)
    expect(screen.getByText(/unavailable until exchange rates/)).toBeInTheDocument()
    expect(screen.queryByText('Actual since generation')).not.toBeInTheDocument()
  })
})

describe('forecast event curves', () => {
  function annotatedReport() {
    const report = snapshot('2026-09-25')
    report.cash_balance_path[7] = { day: 7, low: 20000, expected: 21000, high: 22000 }
    report.cash_balance_path[90] = { day: 90, low: 400, expected: 500, high: 650 }
    report.forecast_events = [
      { day: 7, label: 'Salary', amount: 23000, kind: 'income', source: 'scheduled', event_ref: 'tx:pay', confidence: 'high', reason: 'Upcoming paycheck' },
      { day: 7, label: 'Rent', amount: -3000, kind: 'expense', source: 'inferred', confidence: 'medium', reason: 'Three similar payments' },
      { day: 90, label: 'ETF', amount: -500, kind: 'investment', source: 'planned', confidence: 'low', reason: 'Planned purchase' },
    ]
    return report
  }

  it('groups same-day events, preserves dates across history ranges and navigates by keyboard or touch', () => {
    const report = annotatedReport()
    const { rerender } = render(<AICashOutlookChart {...props} snapshot={report} />)
    const payday = screen.getByRole('button', { name: 'Oct 2, 2026 · Salary, Rent' })
    expect(payday).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Possible range 20\s000 – 22\s000 HUF/)).toBeVisible()
    expect(screen.getByText(/21\s000 HUF/)).toBeVisible()
    expect(screen.getByText(/Scheduled · high confidence/)).toBeVisible()
    expect(screen.getByText(/Estimated from history · medium confidence/)).toBeVisible()
    expect(screen.getByText(/\+23\s000 HUF/)).toBeVisible()
    expect(screen.getByText(/-3\s?000 HUF/)).toBeVisible()
    const last = screen.getByRole('button', { name: 'Dec 24, 2026 · ETF' })
    fireEvent.keyDown(last, { key: 'Enter' })
    expect(screen.getByText('Possible range 400 – 650 HUF')).toBeVisible()
    fireEvent.click(screen.getByRole('radio', { name: 'All time' }))
    expect(screen.getByText('Planned purchase')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Previous forecast event date' }))
    expect(screen.getByText('Upcoming paycheck')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /Dec 24, 2026 · ETF/ }))
    expect(screen.getByText('Planned purchase')).toBeVisible()
    rerender(<AICashOutlookChart {...props} snapshot={snapshot('2026-09-26')} />)
    expect(screen.queryByRole('region', { name: 'Forecast events' })).toBeNull()
    expect(screen.queryByText('Planned purchase')).toBeNull()
  })

  it('keeps a curved range behind the continuous forecast and paints the same curve without dots', () => {
    const { rerender } = render(<AICashOutlookChart snapshot={annotatedReport()} {...props} />)
    const chart = screen.getByTestId('forecast-chart')
    const range = chart.querySelector('[data-forecast-range]')!
    expect(range.getAttribute('d')).toMatch(/^M.* C.* L.* C.* Z$/)
    const line = range.nextElementSibling!.getAttribute('d')
    const salary = screen.getByRole('button', { name: /Salary, Rent/ })
    const highlight = salary.querySelector('path[stroke^="url"]')!.getAttribute('d')!
    expect(highlight).toMatch(/^M.* C/)
    expect(line).toContain(highlight.slice(1))
    expect(chart.querySelector('circle')).toBeNull()
    rerender(<AICashOutlookChart snapshot={snapshot('2026-09-25')} {...props} />)
    expect(chart.querySelector('[data-forecast-range]')).toBeInTheDocument()
  })

  it('keeps touch targets separate when consecutive days reverse direction', () => {
    const report = annotatedReport()
    report.forecast_events![1].day = 8
    render(<AICashOutlookChart snapshot={report} {...props} />)
    const pay = screen.getByRole('button', { name: /Salary/ })
    const rent = screen.getByRole('button', { name: /Rent/ })
    const end = pay.querySelector('clipPath rect')!
    const start = rent.querySelector('clipPath rect')!
    expect(Number(end.getAttribute('x')) + Number(end.getAttribute('width'))).toEqual(Number(start.getAttribute('x')))
    for (const event of [pay, rent]) {
      expect(event.querySelector('path[stroke="transparent"]')).toHaveAttribute('clip-path')
      expect(event.querySelector('path[stroke^="url"]')).toHaveAttribute('pointer-events', 'none')
    }
  })

  it('colors the incoming segment by direction and blends spending and investment shares', () => {
    const report = annotatedReport()
    report.forecast_events!.push({ ...report.forecast_events![1], day: 90, amount: -1500 })
    report.cash_balance_path[90] = { day: 90, low: -1100, expected: -1000, high: -800 }
    render(<AICashOutlookChart snapshot={report} {...props} />)
    const income = screen.getByRole('button', { name: /Salary, Rent/ })
    const outflow = screen.getByRole('button', { name: /ETF, Rent/ })
    const colors = (segment: HTMLElement) => [...segment.querySelectorAll('stop')].map(stop => stop.getAttribute('stop-color'))
    expect(income.querySelector('path[stroke^="url"]')).toBeInTheDocument()
    expect(colors(income)).toContain('hsl(var(--success))')
    expect(colors(income)).not.toContain('var(--review-negative)')
    expect(colors(outflow)).toContain('var(--review-negative)')
    expect(colors(outflow)).toContain('hsl(var(--cash-investing))')
  })

  it('removes event colors, names, amounts and reasons from the chart, tooltip and details in privacy mode', () => {
    const report = annotatedReport()
    privacy.tooltip = { timestamp: new Date(2026, 9, 2).getTime(), label: 'Oct 2, 2026' }
    const { rerender } = render(<AICashOutlookChart {...props} snapshot={report} />)
    expect(screen.getAllByText('Upcoming paycheck')).toHaveLength(2)
    privacy.mode = 'hidden'
    rerender(<AICashOutlookChart {...props} snapshot={report} />)
    expect(screen.queryByRole('button', { name: /Salary/ })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Forecast line colors' })).toBeNull()
    expect(document.querySelector('path[stroke^="url"]')).toBeNull()
    expect(document.body.innerHTML).not.toMatch(/Salary|Upcoming paycheck|Three similar payments|23\s000 HUF|Planned purchase/)
  })
})
