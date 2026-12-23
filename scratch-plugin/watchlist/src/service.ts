/**
 * Coordinates SQLite writes with provider history requests: one serialized
 * refresh at a time, per-security backfill deduplication, and catch-up after a
 * restart that missed the scheduled window.
 *
 * @module dsh-watchlist/service
 */

import { addDays, subtractYears, zonedDate } from './clock.ts'
import type { ResolvedConfig } from './config.ts'
import type { WatchlistDatabase } from './db.ts'
import { fetchHistoryRange } from './history.ts'
import type { SecurityKind } from './provider.ts'
import { lastUpdateAt, updatePassedToday } from './scheduler.ts'

/** Observable state of the background history sync. */
export interface SyncState {
  running: boolean
  lastFinishedAt: string | null
  lastError: string | null
}

/** Result of one refresh over every watched security. */
export interface RefreshSummary {
  items: number
  bars: number
  errors: string[]
  finishedAt: string
}

/** Host-side operations used by routes and the daily timer. */
export interface HistoryService {
  /** Queue a full `historyYears` backfill for one security. */
  backfill(secid: string, kind: SecurityKind): Promise<void>
  /** Refresh every watched security; today's partial bar is skipped before 16:30. */
  refreshAll(includeToday: boolean): Promise<RefreshSummary>
  /** Refresh once when a restart missed the latest scheduled update. */
  catchUp(): Promise<void>
  /** Read the current sync state. */
  state(): SyncState
}

/** Logger surface this service needs from the Cordis context. */
export interface ServiceLogger {
  info(message: string): void
  warn(message: string): void
}

/** Dependencies for the history service. */
export interface HistoryServiceOptions {
  db: WatchlistDatabase
  config: ResolvedConfig
  logger: ServiceLogger
  onChange?(): void
}

/** Metadata key holding the last successful full refresh. */
const META_LAST_REFRESH = 'last_refresh_at'
/** Recent window fetched by each daily refresh. */
const RECENT_DAYS = 14

/**
 * Create the serialized history service.
 * @param options - database, resolved config, and logger.
 * @returns backfill, refresh, catch-up, and state operations.
 */
export function createHistoryService(options: HistoryServiceOptions): HistoryService {
  const { db, config, logger } = options
  const source = {
    historyUrl: config.historyUrl,
    historyTimeoutMs: config.historyTimeoutMs,
    historyRetries: config.historyRetries,
  }
  let running = false
  let lastError: string | null = null
  let activeRefresh: Promise<RefreshSummary> | undefined
  let queue: Promise<unknown> = Promise.resolve()
  const backfills = new Map<string, Promise<void>>()

  const publish = (): void => options.onChange?.()

  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const next = queue.then(task, task)
    queue = next.then(() => undefined, () => undefined)
    return next
  }

  const backfill = (secid: string, kind: SecurityKind): Promise<void> => {
    const existing = backfills.get(secid)
    if (existing !== undefined) return existing
    const task = enqueue(async () => {
      const now = new Date()
      const today = zonedDate(now, config.timeZone)
      logger.info(`watchlist: backfilling ${secid} since ${subtractYears(today, config.historyYears)}`)
      const bars = await fetchHistoryRange(source, secid, kind, subtractYears(today, config.historyYears), today)
      const kept = updatePassedToday(now, config.timeZone, config.updateTime)
        ? bars
        : bars.filter(bar => bar.date < today)
      db.upsertBars(secid, kept)
      db.pruneBars(subtractYears(today, config.historyYears))
      logger.info(`watchlist: stored ${kept.length} daily bars for ${secid}`)
    }).finally(() => {
      backfills.delete(secid)
    })
    backfills.set(secid, task)
    return task
  }

  const runRefresh = async (includeToday: boolean): Promise<RefreshSummary> => {
    running = true
    lastError = null
    publish()
    const today = zonedDate(new Date(), config.timeZone)
    const errors: string[] = []
    let bars = 0
    let items = 0
    try {
      for (const item of db.list()) {
        items += 1
        try {
          const start = item.bars === 0 ? subtractYears(today, config.historyYears) : addDays(today, -RECENT_DAYS)
          const fetched = await fetchHistoryRange(source, item.secid, item.kind, start, today)
          const kept = includeToday ? fetched : fetched.filter(bar => bar.date < today)
          bars += db.upsertBars(item.secid, kept)
        } catch (error) {
          errors.push(`${item.secid}: ${messageOf(error)}`)
        }
      }
      db.pruneBars(subtractYears(today, config.historyYears))
      if (errors.length === 0) db.setMeta(META_LAST_REFRESH, new Date().toISOString())
      return { items, bars, errors, finishedAt: new Date().toISOString() }
    } catch (error) {
      lastError = messageOf(error)
      throw error
    } finally {
      running = false
      if (errors.length > 0) lastError = errors.join('; ')
      publish()
    }
  }

  const refreshAll = (includeToday: boolean): Promise<RefreshSummary> => {
    if (activeRefresh !== undefined) return activeRefresh
    const task = enqueue(() => runRefresh(includeToday))
    activeRefresh = task
    void task.finally(() => {
      if (activeRefresh === task) activeRefresh = undefined
    }).catch(() => {})
    return task
  }

  const catchUp = async (): Promise<void> => {
    if (db.list().length === 0) return
    const now = new Date()
    const scheduled = lastUpdateAt(now, config.timeZone, config.updateTime)
    const last = db.meta(META_LAST_REFRESH)
    const lastAt = last === undefined ? Number.NaN : Date.parse(last)
    if (Number.isFinite(lastAt) && lastAt >= scheduled.getTime()) return
    logger.info('watchlist: catching up daily bars after restart')
    await refreshAll(updatePassedToday(now, config.timeZone, config.updateTime))
  }

  return {
    backfill,
    refreshAll,
    catchUp,
    state() {
      return {
        running,
        lastFinishedAt: db.meta(META_LAST_REFRESH) ?? null,
        lastError,
      }
    },
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
