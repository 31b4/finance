import { describe, expect, it } from 'vitest'
import { parseFinancialOutlookInput, reconcileEvents, remainingPlans } from './financial-outlook'

const validInput = {
  idempotency_key: 'forecast-run-2026-08-26',
  source_revision: 12,
  source_queried_at: '2026-08-26T12:00:00.000Z',
  headline: 'Cash remains stable while scheduled spending increases.',
  horizons: [7, 30, 90].map(days => ({
    days,
    cash_balance: { low: 800, expected: 1_000, high: 1_200 },
  })),
  cash_balance_path: Array.from({ length: 91 }, (_, day) => ({
    day,
    ...(day === 7 || day === 30 || day === 90
      ? { low: 800, expected: 1_000, high: 1_200 }
      : { low: 950, expected: 1_000, high: 1_050 }),
  })),
  drivers: ['Known recurring income'],
  risks: ['Unusual discretionary spending'],
  assumptions: ['No large unrecorded expenses'],
  suggestions: ['Watch the discretionary-spending category'],
}

describe('financial outlook snapshot validation', () => {
  it('normalizes a complete structured forecast with all required horizons', () => {
    const result = parseFinancialOutlookInput(validInput)
    expect(result.horizons.map(horizon => horizon.days)).toEqual([7, 30, 90])
    expect(result.horizons[0].cash_balance).toEqual({ low: 800, expected: 1_000, high: 1_200 })
  })

  it('rejects missing horizons and invalid scenario order', () => {
    expect(() => parseFinancialOutlookInput({ ...validInput, horizons: validInput.horizons.slice(0, 2) })).toThrow('exactly')
    const invalid = structuredClone(validInput)
    invalid.horizons[0].cash_balance = { low: 1_200, expected: 1_000, high: 800 }
    expect(() => parseFinancialOutlookInput(invalid)).toThrow('low <= expected <= high')
  })

  it('requires a complete daily AI cash path that agrees with each horizon', () => {
    expect(() => parseFinancialOutlookInput({ ...validInput, cash_balance_path: validInput.cash_balance_path.slice(0, 90) })).toThrow('every day')
    const mismatched = structuredClone(validInput)
    mismatched.cash_balance_path.find(point => point.day === 7)!.expected = 1_001
    expect(() => parseFinancialOutlookInput(mismatched)).toThrow('exact 7-day')

    const outOfOrder = structuredClone(validInput)
    outOfOrder.cash_balance_path[8].day = 9
    expect(() => parseFinancialOutlookInput(outOfOrder)).toThrow('each whole day')
  })

  it('rejects invalid revisions, timestamps, and oversized narrative text', () => {
    expect(() => parseFinancialOutlookInput({ ...validInput, source_revision: -1 })).toThrow('source_revision')
    expect(() => parseFinancialOutlookInput({ ...validInput, source_queried_at: 'not-a-date' })).toThrow('ISO timestamp')
    expect(() => parseFinancialOutlookInput({ ...validInput, headline: 'x'.repeat(241) })).toThrow('at most 240')
  })
})

const salary = { day: 2, label: 'Salary', amount: 1800, kind: 'income', source: 'inferred', confidence: 'high', reason: 'Six similar deposits.' }

describe('forecast events', () => {
  it.each([
    { day: 0 }, { day: 91 }, { day: 1.5 }, { amount: 0 }, { amount: 0.001 }, { amount: -1 },
    { amount: Infinity }, { kind: 'expense' }, { source: 'scheduled' }, { event_ref: 'tx:1' },
    { label: ' ' }, { label: 'x'.repeat(65) }, { reason: 'x'.repeat(181) }, { confidence: 'sure' }, { kind: 'unknown' },
  ])('rejects invalid event fields %o', invalid => {
    expect(() => parseFinancialOutlookInput({ ...validInput, forecast_events: [{ ...salary, ...invalid }] })).toThrow('forecast_events')
  })

  it('reconciles decimal changes and checks unmarked spending and generation-day offsets', () => {
    const input = parseFinancialOutlookInput({ ...validInput, forecast_events: [
      { ...salary, day: 90, amount: 10.03 },
      { ...salary, day: 1, amount: 100.01, source: 'scheduled', event_ref: 'tx:pay' },
    ] })
    expect(input.forecast_events?.map(event => event.day)).toEqual([1, 90])
    const records = new Map([['2026-08-27', new Map([['tx:pay', 100.01]])]])
    input.cash_balance_path[1].expected = 1099.99
    input.cash_balance_path[1].ordinary_spending = 0.02
    input.cash_balance_path[90].ordinary_spending = 10.03
    const known = new Map([[1, 100.01]])
    expect(reconcileEvents(input, known, records).get(90)).toBe(10.03)
    expect(() => reconcileEvents(input, known, new Map())).toThrow('2026-08-27')
    input.cash_balance_path[2].ordinary_spending = 1
    expect(() => reconcileEvents(input, known, records)).toThrow('only on days')
  })

  it('counts a plan matching a scheduled amount only when both payments are identified', () => {
    const known = new Map([[2, -200]])
    const records = new Map([['2026-08-28', new Map([['tx:rent', -200]])]])
    const rent = { ...salary, label: 'Rent', kind: 'expense', amount: -200, source: 'scheduled', event_ref: 'tx:rent' }
    const plan = { ...salary, label: 'Travel', kind: 'expense', amount: -200, source: 'planned' }
    const reconcile = (forecast_events: unknown[]) => {
      const input = parseFinancialOutlookInput({ ...validInput, forecast_events })
      input.cash_balance_path[2].expected = 600
      return reconcileEvents(input, known, records)
    }
    expect(() => reconcile([plan])).toThrow('duplicates a scheduled amount')
    expect(() => reconcile([{ ...plan, label: ' rent ' }, rent])).toThrow('duplicates a scheduled amount')
    expect(reconcile([plan, rent]).get(2)).toBe(-200)
  })

  it('retains future user plans by absolute date and leaves out expired or inferred events', () => {
    const plan = { ...salary, source: 'planned' }
    expect(remainingPlans([plan, { ...plan, day: 1 }, salary], '2026-08-31', '2026-09-01'))
      .toEqual([{ date: '2026-09-02', label: 'Salary', amount: 1800, kind: 'income', confidence: 'high' }])
    expect(remainingPlans(undefined, '2026-08-31', '2026-09-01')).toEqual([])
  })

  it('bounds events and rejects duplicate estimates and reused scheduled references', () => {
    const scheduled = { ...salary, source: 'scheduled', event_ref: 'tx:1' }
    for (const events of [[salary, salary], [scheduled, { ...scheduled, label: 'Paycheck' }], Array(31).fill(salary)]) {
      expect(() => parseFinancialOutlookInput({ ...validInput, forecast_events: events })).toThrow(/Duplicate|at most 30/)
    }
  })
})
