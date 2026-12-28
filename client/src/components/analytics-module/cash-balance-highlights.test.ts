import { describe, expect, it } from 'vitest'
import { cashChartPoints, cashLine, highlightKey } from './cash-balance-highlights'
import type { CashActivity } from './types'

const [income, spending, investing] = highlightKey.map(entry => entry.color)
const close = (day: number, balance: number, activity: Partial<CashActivity> = {}) => ({
  date: '2026-10-0' + day, formattedDate: 'Oct ' + day, balance,
  activity: { income: 0, expenses: 0, invested: 0, sold: 0, transfers: 0, ...activity },
})

describe('cash movement colors', () => {
  it('colors only significant changes, using actuals for the scale and the direction of each close', () => {
    const points = cashChartPoints([
      close(1, 1000, { income: 1000 }),
      close(2, 1500, { income: 600, expenses: -100 }),
      close(3, 1470, { expenses: -30 }),
      close(4, 1170, { expenses: -200, invested: -100 }),
      close(5, 1470, { sold: 300 }),
      close(6, 1170, { transfers: -300 }),
      close(7, 870, { transfers: -200, invested: -100 }),
      { ...close(8, 50000, { income: 49130 }), projected: true },
    ])
    expect(points.map(point => point.accents)).toEqual([
      undefined, [{ color: income, weight: 600 }], undefined,
      [{ color: spending, weight: 200 }, { color: investing, weight: 100 }],
      [{ color: investing, weight: 300 }], undefined,
      [{ color: investing, weight: 100 }, { color: cashLine, weight: 200 }], undefined,
    ])
  })

  it('keeps quiet windows neutral and distinguishes reinvested sale proceeds from spending', () => {
    expect(cashChartPoints([close(1, 1000), close(2, 999, { expenses: -1 })])[1].accents).toBeUndefined()
    const points = cashChartPoints([
      close(1, 1000), close(2, 900, { expenses: -100, sold: 500, invested: -500 }),
      close(3, 900, { income: 500, expenses: -400, invested: -100 }),
      close(4, 900, { income: 500, invested: -500 }),
    ])
    expect(points[1].accents).toEqual([{ color: spending, weight: 100 }])
    expect(points[2].marker).toBeUndefined()
    expect(points[3].markerColors).toEqual([income, investing])
    expect(points[3].accents).toBeUndefined()
  })
})
