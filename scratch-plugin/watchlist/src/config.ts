/**
 * Watchlist configuration: deployment-varying provider routes, timeouts, and
 * cache timing, validated before any route registers.
 *
 * @module dsh-watchlist/config
 */

import { HarnessError } from '@deepseek-ai/dsh-llm'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { parseUpdateTime } from './clock.ts'
import type { QuoteFormat } from './provider.ts'

/** Plugin config as written in cordis.patch.yml. */
export interface Config {
  /** Prefix for the browser-facing quote and search routes. */
  routeBase?: string
  /** Quote response format the endpoint returns. */
  quoteFormat?: QuoteFormat
  /** Quote endpoint compatible with `quoteFormat`. */
  quoteUrl?: string
  /** Eastmoney-compatible security search endpoint. */
  searchUrl?: string
  /** Public token expected by the default search endpoint. */
  searchToken?: string
  /** Per-request upstream timeout in milliseconds. */
  timeoutMs?: number
  /** How long one upstream response is reused, in milliseconds. */
  cacheTtlMs?: number
  /** Browser refresh cadence in milliseconds, injected into the page. */
  refreshMs?: number
  /** SQLite file holding the watchlist and daily bars. */
  databasePath?: string
  /** Sohu daily-history endpoint; one request returns the full date range. */
  historyUrl?: string
  /** How many years of daily bars to backfill. */
  historyYears?: number
  /** Per-request history timeout in milliseconds. */
  historyTimeoutMs?: number
  /** Retries for transient history provider failures. */
  historyRetries?: number
  /** Eastmoney financial-indicator endpoint for valuation and ROE metrics. */
  fundamentalsUrl?: string
  /** Per-request fundamentals timeout in milliseconds. */
  fundamentalsTimeoutMs?: number
  /** How long parsed financial reports are reused, in milliseconds. */
  fundamentalsCacheTtlMs?: number
  /** Retries for transient fundamentals provider failures. */
  fundamentalsRetries?: number
  /** Browser metrics refresh cadence in milliseconds. */
  metricsRefreshMs?: number
  /** Weekday wall-clock time that refreshes daily bars, in `HH:MM`. */
  updateTime?: string
  /** IANA time zone used for the update time and exchange dates. */
  timeZone?: string
}

/** Validated values with every default resolved. */
export interface ResolvedConfig {
  routeBase: string
  quoteFormat: QuoteFormat
  quoteUrl: string
  searchUrl: string
  searchToken: string
  timeoutMs: number
  cacheTtlMs: number
  refreshMs: number
  databasePath: string
  historyUrl: string
  historyYears: number
  historyTimeoutMs: number
  historyRetries: number
  fundamentalsUrl: string
  fundamentalsTimeoutMs: number
  fundamentalsCacheTtlMs: number
  fundamentalsRetries: number
  metricsRefreshMs: number
  updateTime: string
  timeZone: string
}

/** Page-global carrying the route base and refresh cadence into the browser half. */
export const WATCHLIST_ADVERTISEMENT_KEY = '__DSH_WATCHLIST__'

const DEFAULT_SEARCH_TOKEN = 'D43BF722C8E33BDC906FB84D85E326E8'

/** Default quote endpoints per response format. */
const DEFAULT_QUOTE_URLS: Record<QuoteFormat, string> = {
  tencent: 'https://qt.gtimg.cn/',
  eastmoney: 'https://push2.eastmoney.com/api/qt/ulist.np/get',
}

/**
 * Resolve config defaults and reject values the routes cannot serve.
 * @param config - plugin config from cordis.patch.yml.
 * @returns resolved config.
 * @throws HarnessError when a value is outside its supported domain.
 */
export function resolveConfig(config: Config): ResolvedConfig {
  const routeBase = config.routeBase ?? '/plugins/watchlist'
  if (!routeBase.startsWith('/') || routeBase === '/' || routeBase.endsWith('/')
    || routeBase.includes('?') || routeBase.includes('#')) {
    throw invalid(`routeBase must be an absolute pathname without a trailing slash, query, or fragment: ${JSON.stringify(routeBase)}`)
  }
  const quoteFormat = config.quoteFormat ?? 'tencent'
  if (quoteFormat !== 'tencent' && quoteFormat !== 'eastmoney') {
    throw invalid(`quoteFormat must be tencent or eastmoney: ${JSON.stringify(quoteFormat)}`)
  }
  const quoteUrl = httpUrl(config.quoteUrl ?? DEFAULT_QUOTE_URLS[quoteFormat], 'quoteUrl')
  const searchUrl = httpUrl(config.searchUrl ?? 'https://searchapi.eastmoney.com/api/suggest/get', 'searchUrl')
  const searchToken = (config.searchToken ?? DEFAULT_SEARCH_TOKEN).trim()
  if (searchToken === '' || /\s/.test(searchToken)) {
    throw invalid('searchToken must be a non-empty token without whitespace')
  }
  const databasePath = (config.databasePath ?? defaultDatabasePath()).trim()
  if (databasePath === '') throw invalid('databasePath must be a non-empty path')
  const historyUrl = httpUrl(config.historyUrl ?? 'https://q.stock.sohu.com/hisHq', 'historyUrl')
  const updateTime = config.updateTime ?? '16:30'
  try {
    parseUpdateTime(updateTime)
  } catch (error) {
    throw invalid(messageOf(error))
  }
  const fundamentalsUrl = httpUrl(config.fundamentalsUrl ?? 'https://datacenter-web.eastmoney.com/api/data/v1/get', 'fundamentalsUrl')
  const timeZone = config.timeZone ?? 'Asia/Shanghai'
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format()
  } catch (_error) {
    throw invalid(`timeZone is not a supported IANA zone: ${JSON.stringify(timeZone)}`)
  }
  return {
    routeBase,
    quoteFormat,
    quoteUrl,
    searchUrl,
    searchToken,
    timeoutMs: bounded(config.timeoutMs ?? 8000, 1000, 60000, 'timeoutMs'),
    cacheTtlMs: bounded(config.cacheTtlMs ?? 5000, 0, 60000, 'cacheTtlMs'),
    refreshMs: bounded(config.refreshMs ?? 15000, 5000, 300000, 'refreshMs'),
    databasePath,
    historyUrl,
    historyYears: bounded(config.historyYears ?? 15, 1, 30, 'historyYears'),
    historyTimeoutMs: bounded(config.historyTimeoutMs ?? 15000, 1000, 60000, 'historyTimeoutMs'),
    historyRetries: bounded(config.historyRetries ?? 2, 0, 5, 'historyRetries'),
    fundamentalsUrl,
    fundamentalsTimeoutMs: bounded(config.fundamentalsTimeoutMs ?? 10000, 1000, 60000, 'fundamentalsTimeoutMs'),
    fundamentalsCacheTtlMs: bounded(config.fundamentalsCacheTtlMs ?? 21600000, 0, 86400000, 'fundamentalsCacheTtlMs'),
    fundamentalsRetries: bounded(config.fundamentalsRetries ?? 1, 0, 5, 'fundamentalsRetries'),
    metricsRefreshMs: bounded(config.metricsRefreshMs ?? 300000, 60000, 3600000, 'metricsRefreshMs'),
    updateTime,
    timeZone,
  }
}

function defaultDatabasePath(): string {
  const home = process.env.DSH_HOME?.trim()
  return join(home === undefined || home === '' ? join(homedir(), '.dsh') : home, 'watchlist', 'watchlist.sqlite')
}

function httpUrl(value: string, field: string): string {
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch (_error) {
    throw invalid(`${field} must be an absolute HTTP(S) URL: ${JSON.stringify(value)}`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw invalid(`${field} must use HTTP or HTTPS: ${JSON.stringify(value)}`)
  }
  return parsed.href
}

function bounded(value: number, min: number, max: number, field: string): number {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw invalid(`${field} must be an integer between ${min} and ${max}: ${String(value)}`)
  }
  return value
}

function invalid(message: string): HarnessError {
  return new HarnessError(`watchlist: ${message}`, 'WATCHLIST_INVALID_CONFIG')
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
