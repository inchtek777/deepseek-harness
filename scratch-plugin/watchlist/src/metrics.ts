/**
 * Valuation metrics assembled from stored daily bars, current quotes, and
 * cumulative financial reports. TTM values are derived from the latest report,
 * the prior annual report, and the prior-year report for the same period.
 *
 * @module dsh-watchlist/metrics
 */

import type { DailyBar } from './db.ts'
import type { FinancialReport } from './fundamentals.ts'

/** Columns shown in the watchlist valuation table. */
export interface FundamentalMetrics {
  /** Price / trailing-twelve-month basic EPS. */
  pe: number | null
  /** Market capitalization / trailing-twelve-month non-recurring net profit. */
  peExclNonRecurring: number | null
  /** Price / latest reported net assets per share. */
  pb: number | null
  /** Current PE percentile among the stored daily PE series, in percent. */
  pePercentile: number | null
  /** Number of daily PE observations behind the percentile. */
  pePercentileSamples: number
  /** First daily bar date with a valid PE observation. */
  pePercentileSince: string | null
  /** Latest reported weighted ROE, in percent. */
  roe: number | null
  /** Report period behind the ROE value, as `YYYY-MM-DD`. */
  roeReportDate: string | null
  /** Current price multiplied by total shares. */
  totalMarketCap: number | null
  /** Current price multiplied by free-float shares. */
  floatMarketCap: number | null
  /** Change from the previous year's last close, in percent. */
  ytdChange: number | null
}

/** Inputs for one metrics calculation. */
export interface MetricsInput {
  reports: readonly FinancialReport[]
  bars: readonly DailyBar[]
  price: number | null
  today: string
  fallbackPe: number | null
  fallbackPb: number | null
  fallbackTotalMarketCap: number | null
  fallbackFloatMarketCap: number | null
}

/** One report with its derived trailing-twelve-month values. */
interface ReportPoint {
  report: FinancialReport
  ttmEps: number | null
  ttmNonRecurringProfit: number | null
}

/**
 * Create the all-null metrics object used for unsupported securities.
 * @returns metrics with every valuation field null.
 */
export function emptyMetrics(): FundamentalMetrics {
  return {
    pe: null,
    peExclNonRecurring: null,
    pb: null,
    pePercentile: null,
    pePercentileSamples: 0,
    pePercentileSince: null,
    roe: null,
    roeReportDate: null,
    totalMarketCap: null,
    floatMarketCap: null,
    ytdChange: null,
  }
}

/**
 * Compute valuation metrics for one security.
 * @param input - reports, daily bars, current price, today's date, and quote fallbacks.
 * @returns valuation columns with unavailable values set to null.
 */
export function computeMetrics(input: MetricsInput): FundamentalMetrics {
  const metrics = emptyMetrics()
  const lastBar = input.bars.at(-1)
  const price = positive(input.price) ?? positive(lastBar?.close ?? null)
  const points = buildTimeline(input.reports)
  const latest = points.filter(point => point.report.noticeDate <= input.today).at(-1)
  const totalShares = latest?.report.totalShares ?? null
  const floatShares = latest?.report.floatShares ?? null
  const totalMarketCap = positive(input.fallbackTotalMarketCap)
    ?? (price !== null && totalShares !== null ? price * totalShares : null)
  const floatMarketCap = positive(input.fallbackFloatMarketCap)
    ?? (price !== null && floatShares !== null ? price * floatShares : null)

  const ttmNonRecurringProfit = latest?.ttmNonRecurringProfit ?? null
  const bps = latest?.report.bps ?? null
  metrics.pe = multiple(price, latest?.ttmEps ?? null) ?? positive(input.fallbackPe)
  metrics.peExclNonRecurring = totalMarketCap !== null && ttmNonRecurringProfit !== null && ttmNonRecurringProfit > 0
    ? totalMarketCap / ttmNonRecurringProfit
    : null
  metrics.pb = price !== null && bps !== null && bps > 0 ? price / bps : positive(input.fallbackPb)
  metrics.roe = latest?.report.roe ?? null
  metrics.roeReportDate = latest?.report.reportDate ?? null
  metrics.totalMarketCap = totalMarketCap
  metrics.floatMarketCap = floatMarketCap
  metrics.ytdChange = computeYtdChange(input.bars, price, input.today)

  const currentPe = multiple(price, latest?.ttmEps ?? null)
  if (currentPe !== null) {
    const series = historicalPe(input.bars, points)
    if (series.values.length > 0) {
      const below = series.values.filter(value => value <= currentPe).length
      metrics.pePercentile = (below / series.values.length) * 100
      metrics.pePercentileSamples = series.values.length
      metrics.pePercentileSince = series.since
    }
  }
  return metrics
}

/**
 * Compute the year-to-date change from stored bars and the current price.
 * @param bars - daily bars in ascending trade-date order.
 * @param price - current price, or null to use the latest bar close.
 * @param today - exchange date, as `YYYY-MM-DD`.
 * @returns percentage change from the previous year's last close, or null.
 */
export function computeYtdChange(
  bars: readonly DailyBar[],
  price: number | null,
  today: string,
): number | null {
  const current = positive(price) ?? positive(bars.at(-1)?.close ?? null)
  if (current === null) return null
  const year = Number(today.slice(0, 4))
  if (!Number.isInteger(year)) return null
  const previousEnd = `${year - 1}-12-31`
  let previousClose: number | null = null
  for (let index = bars.length - 1; index >= 0; index -= 1) {
    const bar = bars[index]
    if (bar !== undefined && bar.date <= previousEnd) {
      previousClose = positive(bar.close)
      break
    }
  }
  if (previousClose === null) return null
  return (current / previousClose - 1) * 100
}

function buildTimeline(reports: readonly FinancialReport[]): ReportPoint[] {
  const byDate = new Map(reports.map(report => [report.reportDate, report]))
  const points: ReportPoint[] = []
  for (const report of reports) {
    const year = Number(report.reportDate.slice(0, 4))
    const month = Number(report.reportDate.slice(5, 7))
    let ttmEps = finiteOrNull(report.eps)
    let ttmNonRecurringProfit = finiteOrNull(report.nonRecurringProfit)
    if (month !== 12) {
      const annual = byDate.get(`${year - 1}-12-31`)
      const prior = byDate.get(`${year - 1}-${report.reportDate.slice(5)}`)
      ttmEps = trailing(annual?.eps, report.eps, prior?.eps)
      ttmNonRecurringProfit = trailing(annual?.nonRecurringProfit, report.nonRecurringProfit, prior?.nonRecurringProfit)
    }
    points.push({ report, ttmEps, ttmNonRecurringProfit })
  }
  return points.sort((left, right) => left.report.noticeDate.localeCompare(right.report.noticeDate)
    || left.report.reportDate.localeCompare(right.report.reportDate))
}

function historicalPe(
  bars: readonly DailyBar[],
  points: readonly ReportPoint[],
): { values: number[]; since: string | null } {
  const values: number[] = []
  let since: string | null = null
  let pointer = -1
  for (const bar of bars) {
    while (pointer + 1 < points.length && (points[pointer + 1]?.report.noticeDate ?? '9999-12-31') <= bar.date) {
      pointer += 1
    }
    const eps = pointer >= 0 ? points[pointer]?.ttmEps ?? null : null
    const pe = multiple(bar.close, eps)
    if (pe === null) continue
    values.push(pe)
    if (since === null) since = bar.date
  }
  return { values, since }
}

function trailing(annual: number | null | undefined, current: number | null, prior: number | null | undefined): number | null {
  if (annual === null || annual === undefined || current === null || prior === null || prior === undefined) return null
  const value = annual + current - prior
  return Number.isFinite(value) ? value : null
}

function multiple(price: number | null, eps: number | null): number | null {
  if (price === null || eps === null || price <= 0 || eps <= 0) return null
  return price / eps
}

function finiteOrNull(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function positive(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null
}
