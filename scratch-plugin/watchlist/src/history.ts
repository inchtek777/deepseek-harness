/**
 * Sohu daily-bar history: one date-bounded request returns the full range, so a
 * 15-year backfill needs no pagination. The payload is GBK JSON.
 *
 * @module dsh-watchlist/history
 */

import type { DailyBar } from './db.ts'
import type { SecurityKind } from './provider.ts'

/** History endpoint settings resolved from plugin config. */
export interface HistorySource {
  historyUrl: string
  historyTimeoutMs: number
  /** Retries for HTTP 408/429/5xx and network failures. */
  historyRetries: number
}

/** First retry delay; later attempts double it. */
const RETRY_BASE_MS = 300

/**
 * Map a provider secid and security kind to a Sohu history code.
 * @param secid - provider secid, such as `1.600519`.
 * @param kind - stock, index, or fund; indices use the `zs_` prefix.
 * @returns Sohu code such as `cn_600519` or `zs_000001`; undefined for unsupported markets.
 */
export function toSohuCode(secid: string, kind: SecurityKind): string | undefined {
  const dot = secid.indexOf('.')
  if (dot === -1) return undefined
  const market = secid.slice(0, dot)
  if (market !== '0' && market !== '1') return undefined
  return `${kind === 'index' ? 'zs' : 'cn'}_${secid.slice(dot + 1)}`
}

/**
 * Normalize one Sohu history response.
 * @param payload - parsed provider JSON.
 * @returns valid bars in ascending trade-date order.
 */
export function parseSohuHistory(payload: unknown): DailyBar[] {
  if (!Array.isArray(payload)) return []
  const entry = record(payload[0])
  const rows = entry?.['hq']
  if (!Array.isArray(rows)) return []
  const byDate = new Map<string, DailyBar>()
  for (const raw of rows) {
    if (!Array.isArray(raw) || raw.length < 8) continue
    const date = raw[0]
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const open = decimal(raw[1])
    const close = decimal(raw[2])
    const low = decimal(raw[5])
    const high = decimal(raw[6])
    const volume = decimal(raw[7])
    if (open === null || close === null || low === null || high === null || volume === null) continue
    byDate.set(date, { date, open, close, high, low, volume })
  }
  return [...byDate.values()].sort((left, right) => left.date.localeCompare(right.date))
}

/**
 * Fetch a date range of daily bars in one request.
 * @param source - endpoint, timeout, and transient-failure retries.
 * @param secid - provider secid.
 * @param kind - stock, index, or fund.
 * @param start - first date, inclusive, as `YYYY-MM-DD`.
 * @param end - last date, inclusive, as `YYYY-MM-DD`.
 * @returns normalized bars; empty when the provider cannot address the security.
 * @throws Error when the provider request fails.
 */
export async function fetchHistoryRange(
  source: HistorySource,
  secid: string,
  kind: SecurityKind,
  start: string,
  end: string,
): Promise<DailyBar[]> {
  const code = toSohuCode(secid, kind)
  if (code === undefined) return []
  const target = new URL(source.historyUrl)
  target.searchParams.set('code', code)
  target.searchParams.set('start', start.replaceAll('-', ''))
  target.searchParams.set('end', end.replaceAll('-', ''))
  target.searchParams.set('stat', '1')
  target.searchParams.set('order', 'D')
  target.searchParams.set('period', 'd')
  target.searchParams.set('rt', 'json')
  for (let attempt = 0; ; attempt += 1) {
    let response: Response
    try {
      response = await fetch(target, {
        signal: AbortSignal.timeout(source.historyTimeoutMs),
        headers: { accept: 'application/json', 'user-agent': 'dsh-watchlist/0.1' },
      })
    } catch (error) {
      if (attempt >= source.historyRetries) throw error
      await delay(retryDelay(attempt))
      continue
    }
    if (!response.ok) {
      if (attempt < source.historyRetries && transientStatus(response.status)) {
        await response.body?.cancel().catch(() => {})
        await delay(retryDelay(attempt))
        continue
      }
      throw new Error(`history provider returned HTTP ${response.status}`)
    }
    const text = new TextDecoder('gbk').decode(await response.arrayBuffer())
    return parseSohuHistory(JSON.parse(text)).filter(bar => bar.date >= start && bar.date <= end)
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

function decimal(value: unknown): number | null {
  if (typeof value !== 'string' || value.trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}
