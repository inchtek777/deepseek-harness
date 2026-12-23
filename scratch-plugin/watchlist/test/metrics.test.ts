/** TTM valuation, PE percentile, market caps, ROE, and YTD change. */

import assert from 'node:assert/strict'
import type { DailyBar } from '../src/db.ts'
import type { FinancialReport } from '../src/fundamentals.ts'
import { computeMetrics, computeYtdChange, emptyMetrics } from '../src/metrics.ts'

function closeTo(actual: number | null, expected: number): void {
  assert.ok(actual !== null, `expected ${expected}, got null`)
  assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`)
}

const report = (
  reportDate: string,
  noticeDate: string,
  eps: number | null,
  nonRecurringProfit: number | null,
  roe: number | null,
  bps: number | null,
): FinancialReport => ({
  reportDate,
  noticeDate,
  eps,
  nonRecurringProfit,
  roe,
  bps,
  totalShares: 1000,
  floatShares: 800,
})

const reports: FinancialReport[] = [
  report('2025-03-31', '2025-04-25', 2.5, 2200, 7.5, 90),
  report('2025-06-30', '2025-08-20', 5, 4400, 15, 95),
  report('2025-09-30', '2025-10-30', 7.5, 6600, 22, 98),
  report('2025-12-31', '2026-04-10', 10, 9000, 30, 100),
  report('2026-03-31', '2026-04-25', 3, 2700, 8, 102),
  report('2026-06-30', '2026-08-20', 6, 5400, 16, 105),
  report('2026-09-30', '2026-10-30', 9, 8100, 24, 110),
]

const bar = (date: string, close: number): DailyBar => ({ date, open: close, close, high: close, low: close, volume: 1 })
const bars = [
  bar('2025-12-31', 100),
  bar('2026-05-01', 120),
  bar('2026-09-01', 100),
  bar('2026-11-01', 115),
  bar('2026-12-22', 115),
]

const metrics = computeMetrics({
  reports,
  bars,
  price: 115,
  today: '2026-12-23',
  fallbackPe: null,
  fallbackPb: null,
  fallbackTotalMarketCap: null,
  fallbackFloatMarketCap: null,
})
closeTo(metrics.pe, 10)
closeTo(metrics.peExclNonRecurring, 115000 / 10500)
closeTo(metrics.pb, 115 / 110)
assert.equal(metrics.roe, 24)
assert.equal(metrics.roeReportDate, '2026-09-30')
assert.equal(metrics.totalMarketCap, 115000)
assert.equal(metrics.floatMarketCap, 92000)
closeTo(metrics.ytdChange, 15)
assert.equal(metrics.pePercentileSamples, 4)
assert.equal(metrics.pePercentileSince, '2026-05-01')
closeTo(metrics.pePercentile, 75)

const fallback = computeMetrics({
  reports: [],
  bars,
  price: 120,
  today: '2026-12-23',
  fallbackPe: 12,
  fallbackPb: 2,
  fallbackTotalMarketCap: 120000,
  fallbackFloatMarketCap: 100000,
})
assert.equal(fallback.pe, 12)
assert.equal(fallback.peExclNonRecurring, null)
assert.equal(fallback.pb, 2)
assert.equal(fallback.roe, null)
assert.equal(fallback.totalMarketCap, 120000)
assert.equal(fallback.floatMarketCap, 100000)
assert.equal(fallback.pePercentile, null)
closeTo(fallback.ytdChange, 20)

const loss = computeMetrics({
  reports: [report('2026-09-30', '2026-10-30', -1, -500, -10, 5)],
  bars,
  price: 10,
  today: '2026-12-23',
  fallbackPe: 8,
  fallbackPb: null,
  fallbackTotalMarketCap: null,
  fallbackFloatMarketCap: null,
})
assert.equal(loss.pe, 8, 'negative EPS falls back to the provider PE')
assert.equal(loss.peExclNonRecurring, null)
assert.equal(loss.pb, 2)
assert.equal(loss.roe, -10)
assert.equal(loss.pePercentile, null)

closeTo(computeYtdChange(bars, null, '2026-12-23'), 15)
assert.equal(computeYtdChange([bar('2026-01-02', 100)], 100, '2026-12-23'), null)
assert.equal(computeYtdChange([], 100, '2026-12-23'), null)
assert.deepEqual(emptyMetrics(), {
  pe: null, peExclNonRecurring: null, pb: null,
  pePercentile: null, pePercentileSamples: 0, pePercentileSince: null,
  roe: null, roeReportDate: null, totalMarketCap: null, floatMarketCap: null, ytdChange: null,
})
console.log('metrics tests passed')
