/**
 * Host half of the watchlist bundle: SQLite-backed membership and daily bars,
 * same-origin quote/search/history routes, and a weekday 16:30 refresh timer.
 * Provider cookies, CORS, and credentials stay on the server.
 *
 * @module dsh-watchlist
 */

import { resolveConfig, WATCHLIST_ADVERTISEMENT_KEY } from './config.ts'
import type { Config, ResolvedConfig } from './config.ts'
import { zonedDate } from './clock.ts'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { WatchlistDatabase } from './db.ts'
import type { NewWatchlistItem } from './db.ts'
import { normalizeQuotes, normalizeSearch, normalizeTencentQuotes, parseSecids, SECID_PATTERN, toTencentCode } from './provider.ts'
import { toSohuCode } from './history.ts'
import { createFundamentalsService } from './fundamentals.ts'
import type { FinancialReport } from './fundamentals.ts'
import { computeMetrics, computeYtdChange, emptyMetrics } from './metrics.ts'
import type { QuoteRow, SecurityKind } from './provider.ts'
import { createDailyScheduler, updatePassedToday } from './scheduler.ts'
import { createHistoryService } from './service.ts'

export type { Config } from './config.ts'
export type { DailyBar, WatchlistItem } from './db.ts'
export type { QuoteRow, SecurityCandidate, SecurityKind } from './provider.ts'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'watchlist'

/** The Web carrier; without it the browser half has no data routes. */
export const inject = ['webServer']

/** One structured page-injection row this plugin contributes. */
interface IndexInjection {
  kind: 'global'
  name: string
  value: unknown
}

/** One same-origin resource route registered on the Host Web carrier. */
interface WebResourceRoute {
  kind: 'exact'
  path: string
  resource: (request: Request) => Promise<Response>
}

/** One same-origin raw HTTP route for methods a resource route does not accept. */
interface WebHandlerRoute {
  kind: 'exact'
  path: string
  handler: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>
}

/**
 * Host services this plugin consumes. The Cordis plugin context satisfies this
 * structurally; keeping the local declaration avoids binding an out-of-tree
 * bundle to this checkout's source project references.
 */
export interface WatchlistContext {
  /** Subscribe to the page-injection collector. */
  on(event: 'webserver/index-inject', listener: (table: IndexInjection[]) => void): void
  /** Register a contribution whose disposer runs with the plugin. */
  effect(factory: () => () => void, name: string): void
  /** The browser HTTP carrier. */
  webServer: { register(route: WebResourceRoute | WebHandlerRoute): () => void }
  /** Host logger used for sync and provider failures. */
  logger: { info(message: string): void; warn(message: string): void }
}

/** Browser route responses reused per upstream key. */
interface CachedBody {
  expires: number
  body: unknown
}

/** Browser quote payload shared by the quote and metrics routes. */
interface QuoteBody {
  updatedAt: string
  items: QuoteRow[]
}

/** Largest quote cache entry count; stale keys are evicted before growth. */
const MAX_CACHE_ENTRIES = 100
/** Largest accepted search query length. */
const MAX_QUERY_LENGTH = 40
/** Largest history window a browser may request. */
const MAX_HISTORY_DAYS = 5000

/**
 * Open the plugin database, mount every route, and start the daily refresh.
 * @param ctx - plugin context; disposal closes the database and stops timers.
 * @param config - provider routes, storage path, and refresh timing.
 * @throws a `HarnessError` when config is invalid.
 */
export function apply(ctx: WatchlistContext, config: Config): void {
  const resolved = resolveConfig(config)
  const quotes = new Map<string, CachedBody>()
  const searches = new Map<string, CachedBody>()
  const db = new WatchlistDatabase(resolved.databasePath)
  ctx.effect(() => () => db.close(), 'watchlist: database')

  const history = createHistoryService({ db, config: resolved, logger: ctx.logger })
  const fundamentals = createFundamentalsService({
    fundamentalsUrl: resolved.fundamentalsUrl,
    fundamentalsTimeoutMs: resolved.fundamentalsTimeoutMs,
    fundamentalsCacheTtlMs: resolved.fundamentalsCacheTtlMs,
    fundamentalsRetries: resolved.fundamentalsRetries,
  })
  const listed = () => db.list().map(item => ({
    ...item,
    historySupported: toSohuCode(item.secid, item.kind) !== undefined,
  }))
  const scheduler = createDailyScheduler({
    timeZone: resolved.timeZone,
    updateTime: resolved.updateTime,
    run: async () => {
      const summary = await history.refreshAll(updatePassedToday(new Date(), resolved.timeZone, resolved.updateTime))
      if (summary.errors.length > 0) ctx.logger.warn(`watchlist: daily refresh: ${summary.errors.join('; ')}`)
    },
    onError: (error) => ctx.logger.warn(`watchlist: daily refresh failed: ${messageOf(error)}`),
  })

  ctx.on('webserver/index-inject', (table) => {
    table.push({
      kind: 'global',
      name: WATCHLIST_ADVERTISEMENT_KEY,
      value: {
        routeBase: resolved.routeBase,
        refreshMs: resolved.refreshMs,
        metricsRefreshMs: resolved.metricsRefreshMs,
      },
    })
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${resolved.routeBase}/items`,
    handler: async (request, response) => {
      try {
        if (request.method === 'GET') {
          sendJson(response, 200, { items: listed(), sync: history.state() })
          return
        }
        if (request.method === 'POST') {
          const item = parseItem(await readJson(request).catch(() => undefined))
          if (item === undefined) {
            sendJson(response, 400, errorBody('invalid-item', 'secid, code, name, kind, and market are required'))
            return
          }
          if (!db.add(item)) {
            sendJson(response, 409, errorBody('duplicate', 'security is already watched'))
            return
          }
          if (toSohuCode(item.secid, item.kind) !== undefined) {
            void history.backfill(item.secid, item.kind).catch((error: unknown) => {
              ctx.logger.warn(`watchlist: backfill ${item.secid} failed: ${messageOf(error)}`)
            })
          }
          sendJson(response, 201, { item: listed().find(entry => entry.secid === item.secid), sync: history.state() })
          return
        }
        if (request.method === 'DELETE') {
          const secid = new URL(request.url ?? '/', 'http://localhost').searchParams.get('secid')
          if (secid === null || !SECID_PATTERN.test(secid)) {
            sendJson(response, 400, errorBody('invalid-item', `invalid secid: ${String(secid)}`))
            return
          }
          sendJson(response, 200, { removed: db.remove(secid) })
          return
        }
        sendJson(response, 405, errorBody('method-not-allowed', `method ${request.method} is not supported`), {
          allow: 'GET, POST, DELETE',
        })
      } catch (error) {
        sendJson(response, 500, errorBody('storage-error', messageOf(error)))
      }
    },
  }), 'watchlist: items route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${resolved.routeBase}/history`,
    resource: async (request) => {
      if (request.method !== 'GET') return failure(405, 'method-not-allowed', `method ${request.method} is not supported`)
      const url = new URL(request.url)
      const secid = url.searchParams.get('secid')
      if (secid === null || !SECID_PATTERN.test(secid)) {
        return failure(400, 'invalid-item', `invalid secid: ${String(secid)}`)
      }
      const requested = Number(url.searchParams.get('days') ?? '250')
      const days = Number.isInteger(requested) && requested >= 1 && requested <= MAX_HISTORY_DAYS ? requested : 250
      return json(200, { secid, bars: db.history(secid, days) })
    },
  }), 'watchlist: history route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${resolved.routeBase}/refresh`,
    handler: async (request, response) => {
      if (request.method !== 'POST') {
        sendJson(response, 405, errorBody('method-not-allowed', `method ${request.method} is not supported`), {
          allow: 'POST',
        })
        return
      }
      try {
        const summary = await history.refreshAll(updatePassedToday(new Date(), resolved.timeZone, resolved.updateTime))
        sendJson(response, 200, summary)
      } catch (error) {
        sendJson(response, 502, errorBody('refresh-unavailable', messageOf(error)))
      }
    },
  }), 'watchlist: refresh route')

  const quoteBody = async (secids: string[]): Promise<QuoteBody> => {
    const key = secids.join(',')
    const cached = fresh(quotes, key) as QuoteBody | undefined
    if (cached !== undefined) return cached
    const body = {
      updatedAt: new Date().toISOString(),
      items: await loadQuotes(secids, resolved),
    }
    remember(quotes, key, body, resolved.cacheTtlMs)
    return body
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${resolved.routeBase}/quotes`,
    resource: async (request) => {
      let secids: string[]
      try {
        secids = parseSecids(new URL(request.url).searchParams.get('secids'))
      } catch (error) {
        return failure(400, 'invalid-request', messageOf(error))
      }
      try {
        return json(200, await quoteBody(secids))
      } catch (error) {
        return failure(502, 'quote-unavailable', messageOf(error))
      }
    },
  }), 'watchlist: quote route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${resolved.routeBase}/metrics`,
    resource: async (request) => {
      if (request.method !== 'GET') {
        return failure(405, 'method-not-allowed', `method ${request.method} is not supported`)
      }
      let secids: string[]
      try {
        secids = parseSecids(new URL(request.url).searchParams.get('secids'))
      } catch (error) {
        return failure(400, 'invalid-request', messageOf(error))
      }
      const watched = new Map(db.list().map(item => [item.secid, item]))
      let quoteRows: QuoteRow[] = []
      try {
        quoteRows = (await quoteBody(secids)).items
      } catch (error) {
        ctx.logger.warn(`watchlist: metrics quote lookup failed: ${messageOf(error)}`)
      }
      const quotesBySecid = new Map(quoteRows.map(row => [row.secid, row]))
      const today = zonedDate(new Date(), resolved.timeZone)
      const items = await mapLimit(secids, 4, async (secid) => {
        const item = watched.get(secid)
        if (item === undefined) return { secid, ...emptyMetrics() }
        const bars = db.history(secid, MAX_HISTORY_DAYS)
        const quote = quotesBySecid.get(secid)
        const price = quote?.price ?? bars.at(-1)?.close ?? null
        if (item.kind !== 'stock') {
          return { secid, ...emptyMetrics(), ytdChange: computeYtdChange(bars, price, today) }
        }
        let reports: FinancialReport[] = []
        try {
          reports = await fundamentals.load(secid)
        } catch (error) {
          ctx.logger.warn(`watchlist: fundamentals ${secid} failed: ${messageOf(error)}`)
        }
        return {
          secid,
          ...computeMetrics({
            reports,
            bars,
            price,
            today,
            fallbackPe: quote?.pe ?? null,
            fallbackPb: quote?.pb ?? null,
            fallbackTotalMarketCap: quote?.totalMarketCap ?? null,
            fallbackFloatMarketCap: quote?.floatMarketCap ?? null,
          }),
        }
      })
      return json(200, { updatedAt: new Date().toISOString(), items })
    },
  }), 'watchlist: metrics route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${resolved.routeBase}/search`,
    resource: async (request) => {
      const url = new URL(request.url)
      const query = (url.searchParams.get('q') ?? '').trim()
      if (query === '' || query.length > MAX_QUERY_LENGTH) {
        return failure(400, 'invalid-request', `q must be 1-${MAX_QUERY_LENGTH} characters`)
      }
      const requested = Number(url.searchParams.get('limit') ?? '8')
      const limit = Number.isInteger(requested) && requested >= 1 && requested <= 20 ? requested : 8
      const key = `${query}\u0000${limit}`
      const cached = fresh(searches, key)
      if (cached !== undefined) return json(200, cached)

      try {
        const target = new URL(resolved.searchUrl)
        target.searchParams.set('input', query)
        target.searchParams.set('type', '14')
        target.searchParams.set('token', resolved.searchToken)
        target.searchParams.set('count', String(limit))
        const upstream = await requestJson(target, resolved.timeoutMs)
        const body = { items: normalizeSearch(upstream, limit) }
        remember(searches, key, body, resolved.cacheTtlMs)
        return json(200, body)
      } catch (error) {
        return failure(502, 'search-unavailable', messageOf(error))
      }
    },
  }), 'watchlist: search route')

  ctx.effect(() => {
    scheduler.start()
    return () => scheduler.stop()
  }, 'watchlist: daily refresh')

  ctx.effect(() => {
    const timer = setTimeout(() => {
      void history.catchUp().catch((error: unknown) => {
        ctx.logger.warn(`watchlist: startup catch-up failed: ${messageOf(error)}`)
      })
    }, 3000)
    return () => clearTimeout(timer)
  }, 'watchlist: startup catch-up')
}

/**
 * Fetch and normalize quotes with the configured provider format.
 * @param secids - validated secids in request order.
 * @param config - resolved provider route and timeout.
 * @returns quote rows; securities the provider cannot address are omitted.
 */
async function loadQuotes(secids: string[], config: ResolvedConfig): Promise<QuoteRow[]> {
  const target = new URL(config.quoteUrl)
  if (config.quoteFormat === 'tencent') {
    const codes: string[] = []
    for (const secid of secids) {
      const code = toTencentCode(secid)
      if (code !== undefined) codes.push(code)
    }
    if (codes.length === 0) return []
    target.searchParams.set('q', codes.join(','))
    return normalizeTencentQuotes(await requestText(target, config.timeoutMs))
  }
  target.searchParams.set('fltt', '2')
  target.searchParams.set('secids', secids.join(','))
  target.searchParams.set('fields', 'f12,f13,f14,f2,f3,f4,f9,f20,f21,f23,f164')
  return normalizeQuotes(await requestJson(target, config.timeoutMs))
}

function parseItem(value: unknown): NewWatchlistItem | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const row = value as Record<string, unknown>
  const secid = typeof row['secid'] === 'string' ? row['secid'].trim() : ''
  const code = typeof row['code'] === 'string' ? row['code'].trim() : ''
  const name = typeof row['name'] === 'string' ? row['name'].trim() : ''
  const kind = row['kind']
  const market = typeof row['market'] === 'string' ? row['market'].trim() : ''
  if (!SECID_PATTERN.test(secid) || code === '' || code.length > 24 || name === '' || name.length > 80
    || !isKind(kind) || market.length > 40) {
    return undefined
  }
  return { secid, code, name, kind, market }
}

function isKind(value: unknown): value is SecurityKind {
  return value === 'stock' || value === 'index' || value === 'fund'
}

async function requestJson(target: URL, timeoutMs: number): Promise<unknown> {
  const response = await fetch(target, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { accept: 'application/json', 'user-agent': 'dsh-watchlist/0.1' },
  })
  if (!response.ok) throw new Error(`provider returned HTTP ${response.status}`)
  return await response.json()
}

async function requestText(target: URL, timeoutMs: number): Promise<string> {
  const response = await fetch(target, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { accept: 'text/plain', 'user-agent': 'dsh-watchlist/0.1' },
  })
  if (!response.ok) throw new Error(`provider returned HTTP ${response.status}`)
  return new TextDecoder('gbk').decode(await response.arrayBuffer())
}

function fresh(cache: Map<string, CachedBody>, key: string): unknown {
  const entry = cache.get(key)
  if (entry === undefined || entry.expires <= Date.now()) return undefined
  return entry.body
}

function remember(cache: Map<string, CachedBody>, key: string, body: unknown, ttlMs: number): void {
  if (ttlMs === 0) return
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, { expires: Date.now() + ttlMs, body })
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function failure(status: number, code: string, message: string): Response {
  return json(status, { error: { code, message } })
}

function errorBody(code: string, message: string): unknown {
  return { error: { code, message } }
}

function sendJson(
  response: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): void {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  })
  response.end(JSON.stringify(body))
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > 64 * 1024) throw new Error('request body is too large')
    chunks.push(buffer)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function mapLimit<R>(
  values: readonly string[],
  limit: number,
  task: (value: string) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(values.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, values.length) }, async () => {
    for (;;) {
      const index = next
      next += 1
      if (index >= values.length) return
      const value = values[index]
      if (value === undefined) continue
      results[index] = await task(value)
    }
  })
  await Promise.all(workers)
  return results
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
