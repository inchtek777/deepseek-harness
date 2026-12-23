/**
 * Eastmoney financial indicators for valuation metrics. Reports are cumulative
 * year-to-date values, so TTM values are assembled in `metrics.ts` from the
 * current report and its prior-year counterparts.
 *
 * @module dsh-watchlist/fundamentals
 */

/** One financial report needed for valuation metrics. */
export interface FinancialReport {
  /** Report period end, as `YYYY-MM-DD`. */
  reportDate: string
  /** Public notice date, as `YYYY-MM-DD`. */
  noticeDate: string
  /** Basic earnings per share for the cumulative period. */
  eps: number | null
  /** Net profit excluding non-recurring items for the cumulative period. */
  nonRecurringProfit: number | null
  /** Weighted return on equity for the cumulative period, in percent. */
  roe: number | null
  /** Net assets per share at the report date. */
  bps: number | null
  /** Total shares at the report date. */
  totalShares: number | null
  /** Free-float shares at the report date. */
  floatShares: number | null
}

/** Fundamentals endpoint settings resolved from plugin config. */
export interface FundamentalsSource {
  fundamentalsUrl: string
  fundamentalsTimeoutMs: number
  fundamentalsCacheTtlMs: number
  fundamentalsRetries: number
}

/** Cached financial reports for one security. */
export interface FundamentalsService {
  /**
   * Load reports for one security, reusing a cached response while fresh.
   * @param secid - provider secid, such as `1.600519`.
   * @returns reports in ascending report-date order.
   */
  load(secid: string): Promise<FinancialReport[]>
}

/** Financial reports fetched per page; 50 keeps the provider response small. */
const PAGE_SIZE = 50
/** Pages fetched per security; two pages cover at least 15 years of quarters. */
const MAX_PAGES = 2
/** Retry delay base in milliseconds. */
const RETRY_BASE_MS = 300
/** Selected provider columns; unused balance-sheet fields are omitted. */
const COLUMNS = 'SECUCODE,REPORT_DATE,NOTICE_DATE,REPORT_TYPE,EPSJB,KCFJCXSYJLR,ROEJQ,BPS,TOTAL_SHARE,A_FREE_SHARE,B_FREE_SHARE'

/**
 * Map a provider secid to the Eastmoney security code used by financial reports.
 * @param secid - provider secid, such as `1.600519`.
 * @returns code such as `600519.SH`; undefined for markets without reports.
 */
export function toSecucode(secid: string): string | undefined {
  const dot = secid.indexOf('.')
  if (dot === -1) return undefined
  const market = secid.slice(0, dot)
  const code = secid.slice(dot + 1)
  if (market === '1') return `${code}.SH`
  if (market === '0') return `${code}.${code.startsWith('4') || code.startsWith('8') ? 'BJ' : 'SZ'}`
  return undefined
}

/**
 * Normalize one financial-report page.
 * @param payload - parsed provider JSON.
 * @returns valid reports in ascending report-date order and the provider page count.
 */
export function parseFinancialReports(payload: unknown): { reports: FinancialReport[]; pages: number } {
  const result = record(payload)?.['result']
  const data = record(result)?.['data']
  if (!Array.isArray(data)) return { reports: [], pages: 1 }
  const pages = integer(record(result)?.['pages']) ?? 1
  const byDate = new Map<string, FinancialReport>()
  for (const raw of data) {
    const row = record(raw)
    if (row === undefined) continue
    const reportDate = dateOnly(row['REPORT_DATE'])
    const noticeDate = dateOnly(row['NOTICE_DATE'])
    if (reportDate === null || noticeDate === null) continue
    const aShares = numberOrNull(row['A_FREE_SHARE'])
    const bShares = numberOrNull(row['B_FREE_SHARE'])
    const floatShares = aShares === null && bShares === null
      ? null
      : (aShares ?? 0) + (bShares ?? 0)
    byDate.set(reportDate, {
      reportDate,
      noticeDate,
      eps: numberOrNull(row['EPSJB']),
      nonRecurringProfit: numberOrNull(row['KCFJCXSYJLR']),
      roe: numberOrNull(row['ROEJQ']),
      bps: numberOrNull(row['BPS']),
      totalShares: numberOrNull(row['TOTAL_SHARE']),
      floatShares,
    })
  }
  const reports = [...byDate.values()].sort((left, right) => left.reportDate.localeCompare(right.reportDate))
  return { reports, pages }
}

/**
 * Fetch financial reports for one security.
 * @param source - endpoint, timeout, and retry settings.
 * @param secid - provider secid.
 * @returns reports in ascending report-date order; empty for unsupported markets.
 * @throws Error when the provider request fails.
 */
export async function fetchFinancialReports(
  source: FundamentalsSource,
  secid: string,
): Promise<FinancialReport[]> {
  const secucode = toSecucode(secid)
  if (secucode === undefined) return []
  const first = await fetchPage(source, secucode, 1)
  if (first.pages <= 1 || first.reports.length === 0) return first.reports
  let second: { reports: FinancialReport[]; pages: number }
  try {
    second = await fetchPage(source, secucode, 2)
  } catch (_error) {
    return first.reports
  }
  const byDate = new Map(first.reports.map(report => [report.reportDate, report]))
  for (const report of second.reports) byDate.set(report.reportDate, report)
  return [...byDate.values()].sort((left, right) => left.reportDate.localeCompare(right.reportDate))
}

/**
 * Create a report cache shared by every metrics request.
 * @param source - endpoint, timeout, cache lifetime, and retries.
 * @returns a loader that deduplicates concurrent requests for one security.
 */
export function createFundamentalsService(source: FundamentalsSource): FundamentalsService {
  const cache = new Map<string, { expires: number; reports: FinancialReport[] }>()
  const inflight = new Map<string, Promise<FinancialReport[]>>()
  return {
    load(secid) {
      const cached = cache.get(secid)
      if (cached !== undefined && cached.expires > Date.now()) return Promise.resolve(cached.reports)
      const pending = inflight.get(secid)
      if (pending !== undefined) return pending
      const task = fetchFinancialReports(source, secid).then((reports) => {
        if (reports.length > 0 && source.fundamentalsCacheTtlMs > 0) {
          cache.set(secid, { expires: Date.now() + source.fundamentalsCacheTtlMs, reports })
        }
        return reports
      }).finally(() => {
        inflight.delete(secid)
      })
      inflight.set(secid, task)
      return task
    },
  }
}

async function fetchPage(
  source: FundamentalsSource,
  secucode: string,
  pageNumber: number,
): Promise<{ reports: FinancialReport[]; pages: number }> {
  const target = new URL(source.fundamentalsUrl)
  target.searchParams.set('reportName', 'RPT_F10_FINANCE_MAINFINADATA')
  target.searchParams.set('columns', COLUMNS)
  target.searchParams.set('filter', `(SECUCODE="${secucode}")`)
  target.searchParams.set('pageNumber', String(pageNumber))
  target.searchParams.set('pageSize', String(PAGE_SIZE))
  target.searchParams.set('sortTypes', '-1')
  target.searchParams.set('sortColumns', 'REPORT_DATE')
  target.searchParams.set('source', 'WEB')
  target.searchParams.set('client', 'WEB')

  for (let attempt = 0; ; attempt += 1) {
    let response: Response
    try {
      response = await fetch(target, {
        signal: AbortSignal.timeout(source.fundamentalsTimeoutMs),
        headers: { accept: 'application/json', 'user-agent': 'dsh-watchlist/0.1' },
      })
    } catch (error) {
      if (attempt >= source.fundamentalsRetries) throw error
      await delay(retryDelay(attempt))
      continue
    }
    if (!response.ok) {
      if (attempt < source.fundamentalsRetries && transientStatus(response.status)) {
        await response.body?.cancel().catch(() => {})
        await delay(retryDelay(attempt))
        continue
      }
      throw new Error(`fundamentals provider returned HTTP ${response.status}`)
    }
    let payload: unknown
    try {
      payload = await response.json()
    } catch (error) {
      if (attempt >= source.fundamentalsRetries) throw error
      await delay(retryDelay(attempt))
      continue
    }
    const parsed = parseFinancialReports(payload)
    if (parsed.reports.length === 0 && pageNumber === 1) {
      const message = record(payload)?.['message']
      if (typeof message === 'string' && message !== '' && message !== 'ok') {
        if (attempt >= source.fundamentalsRetries) throw new Error(`fundamentals provider: ${message}`)
        await delay(retryDelay(attempt))
        continue
      }
    }
    return parsed
  }
}

function transientStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500
}

function retryDelay(attempt: number): number {
  return RETRY_BASE_MS * 2 ** attempt
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function dateOnly(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const date = value.slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function integer(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}
