import { describe, expect, it } from 'vitest'
import { buildBalanceTrend, buildCashActivityClassifier, clipBalancesToPeriod } from './cash-balance-trend'
import type { Transaction } from './types'

const balances = [
  { date: '2026-09-20', balance: 1000 },
  { date: '2026-10-05', balance: 1500 },
  { date: '2026-10-27', balance: 1400 },
]

describe('cash balance period clipping', () => {
  it('opens a month on the 1st with the carried balance and fills quiet days through today', () => {
    const month = clipBalancesToPeriod(balances, { start: '2026-10-01', end: '2026-10-31', daily: true })
    expect(month).toHaveLength(27)
    expect(month[0]).toEqual({ date: '2026-10-01', balance: 1000 })
    expect(month[3]).toEqual({ date: '2026-10-04', balance: 1000 })
    expect(month[4]).toEqual({ date: '2026-10-05', balance: 1500 })
    expect(month.at(-1)).toEqual({ date: '2026-10-27', balance: 1400 })
  })

  it('carries a finished period to its last day and pads a year without filling every day', () => {
    expect(clipBalancesToPeriod(balances, { start: '2026-09-01', end: '2026-09-30' })).toEqual([
      { date: '2026-09-20', balance: 1000 }, { date: '2026-09-30', balance: 1000 },
    ])
    expect(clipBalancesToPeriod([{ date: '2025-12-30', balance: 50 }, ...balances], { start: '2026-01-01', end: '2026-12-31' })).toEqual([
      { date: '2026-01-01', balance: 50 }, ...balances,
    ])
  })

  it('does not invent a balance before the first record', () => {
    expect(clipBalancesToPeriod(balances, { start: '2026-09-01', end: '2026-09-30', daily: true })[0]).toEqual({ date: '2026-09-20', balance: 1000 })
    expect(clipBalancesToPeriod([], { start: '2026-10-01', end: '2026-10-31', daily: true })).toEqual([])
  })
})

describe('cash activity at each close', () => {
  const accounts = [
    { id: 'cash', name: 'Cash', type: 'cash', balance: 700000, currency: 'HUF' },
    { id: 'fund', name: 'Fund', type: 'investment', balance: 1, currency: 'SHARE' },
  ]
  const period = { today: '2026-10-06', startDate: '2026-10-01', endDate: '2026-10-31' }
  const paid = { id: 'paid', account_id: 'cash', amount: -100000, date: '2026-10-02', linked_transaction_id: 'buy' }
  const buy = { id: 'buy', account_id: 'fund', amount: 250, date: paid.date, linked_transaction_id: paid.id }

  it.each(['month', 'year', 'allTime'] as const)('preserves mixed and fully offset activity without changing %s closes', range => {
    const transactions = [
      { id: 'opening', account_id: 'cash', amount: 1000000, date: '2026-09-30' },
      paid,
      { id: 'rent', account_id: 'cash', amount: -200000, date: paid.date },
      { id: 'salary', account_id: 'cash', amount: 500000, date: '2026-10-04' },
      { id: 'reinvested', account_id: 'cash', amount: -500000, date: '2026-10-04', linked_transaction_id: 'second' },
    ]
    const history = [...transactions, buy, { ...buy, id: 'second', date: '2026-10-04', linked_transaction_id: 'reinvested' }]
    const input = {
      ...period, period: range, currentBalance: 700000, transactions, amountOf: (tx: Transaction) => tx.amount,
      ...(range === 'year' && { startDate: '2026-01-01', endDate: '2026-12-31' }),
    }
    const result = buildBalanceTrend({ ...input, classifyActivity: buildCashActivityClassifier(accounts, history) })
    expect(result.map(point => ({ ...point, activity: undefined }))).toEqual(buildBalanceTrend(input))
    expect(result.find(point => point.date === paid.date)).toMatchObject({
      balance: 700000, activity: { income: 0, expenses: -200000, invested: -100000, sold: 0, transfers: 0 },
    })
    expect(result.find(point => point.date === '2026-10-04')).toMatchObject({
      balance: 700000, activity: { income: 500000, expenses: 0, invested: -500000, sold: 0, transfers: 0 },
    })
    expect(result.filter(point => point.activity).map(point => point.date)).toEqual(
      range === 'month' ? [paid.date, '2026-10-04'] : ['2026-09-30', paid.date, '2026-10-04'])
  })

  it('keeps unresolved, conflicting and cash-only links neutral', () => {
    const invalidPeers: Transaction[][] = [
      [], [{ ...buy, linked_transaction_id: 'other' }], [{ ...buy, date: '2026-10-03' }],
      [{ ...buy, status: 'pending' }], [{ ...buy, amount: -250 }], [{ ...buy, account_id: 'cash' }],
      [buy, { ...buy, id: 'duplicate' }], [buy, { ...paid, id: 'another' }],
      [buy, { ...buy, account_id: 'cash', linked_transaction_id: undefined }],
    ]
    for (const peers of invalidPeers) {
      expect(buildCashActivityClassifier(accounts, [paid, ...peers])(paid)).toBe('transfers')
    }
  })

  it('sums split lines exactly and leaves projected closes without actual activity', () => {
    const transactions: Transaction[] = [
      ...[0.1, 0.2].map((amount, index) => ({ id: String(index), account_id: 'cash', date: paid.date, amount: -amount, split_id: 's' })),
      { id: 'posted', account_id: 'cash', date: period.today, amount: 12 },
      { id: 'due', account_id: 'cash', date: period.today, amount: 3, status: 'pending', pending_kind: 'upcoming' },
      { id: 'review', account_id: 'cash', date: paid.date, amount: 80, status: 'pending', pending_kind: 'mcp_review' },
    ]
    const result = buildBalanceTrend({
      ...period, period: 'month', currentBalance: 100, transactions, amountOf: tx => tx.amount,
      classifyActivity: buildCashActivityClassifier(accounts, transactions),
    })
    expect(result[0]).toMatchObject({ balance: 88, activity: { income: 0, expenses: -0.3 } })
    expect(result.at(-1)).toMatchObject({ projected: true, balance: 103 })
    expect(result.at(-1)?.activity).toBeUndefined()
  })
})
