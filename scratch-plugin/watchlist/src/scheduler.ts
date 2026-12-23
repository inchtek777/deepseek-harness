/**
 * Daily refresh scheduling in the exchange time zone. The timer fires at the
 * configured wall-clock time on Monday through Friday; the refresh itself is
 * idempotent, so exchange holidays simply produce no new bars.
 *
 * @module dsh-watchlist/scheduler
 */

import { addDays, parseUpdateTime, wallTimeToInstant, zonedParts } from './clock.ts'

/** Timer hooks injected so tests can observe scheduling without waiting. */
export interface SchedulerTimers {
  now(): Date
  setTimer(callback: () => void, delayMs: number): unknown
  clearTimer(handle: unknown): void
}

/** One daily scheduler configuration. */
export interface DailySchedulerOptions {
  timeZone: string
  updateTime: string
  run(): Promise<void>
  onError?(error: unknown): void
  timers?: SchedulerTimers
}

/** A started scheduler that can be stopped with the plugin. */
export interface DailyScheduler {
  start(): void
  stop(): void
}

/**
 * Find the next scheduled update instant after one instant.
 * @param now - comparison instant.
 * @param timeZone - IANA time zone.
 * @param updateTime - `HH:MM` wall-clock time.
 * @returns the next Monday-Friday update instant, always after `now`.
 */
export function nextUpdateAt(now: Date, timeZone: string, updateTime: string): Date {
  const { hour, minute } = parseUpdateTime(updateTime)
  const parts = zonedParts(now, timeZone)
  for (let offset = 0; offset < 8; offset += 1) {
    const date = addDays(`${parts.year}-${pad(parts.month)}-${pad(parts.day)}`, offset)
    const [year, month, day] = date.split('-').map(Number)
    const candidate = wallTimeToInstant(year ?? 0, month ?? 1, day ?? 1, hour, minute, timeZone)
    if (candidate.getTime() <= now.getTime()) continue
    const weekday = zonedParts(candidate, timeZone).weekday
    if (weekday <= 4) return candidate
  }
  throw new Error('could not find the next weekday update')
}

/**
 * Find the most recent scheduled update instant at or before one instant.
 * @param now - comparison instant.
 * @param timeZone - IANA time zone.
 * @param updateTime - `HH:MM` wall-clock time.
 * @returns the latest Monday-Friday update instant not after `now`.
 */
export function lastUpdateAt(now: Date, timeZone: string, updateTime: string): Date {
  const { hour, minute } = parseUpdateTime(updateTime)
  const parts = zonedParts(now, timeZone)
  for (let offset = 0; offset > -10; offset -= 1) {
    const date = addDays(`${parts.year}-${pad(parts.month)}-${pad(parts.day)}`, offset)
    const [year, month, day] = date.split('-').map(Number)
    const candidate = wallTimeToInstant(year ?? 0, month ?? 1, day ?? 1, hour, minute, timeZone)
    if (candidate.getTime() > now.getTime()) continue
    const weekday = zonedParts(candidate, timeZone).weekday
    if (weekday <= 4) return candidate
  }
  throw new Error('could not find the last weekday update')
}

/**
 * Start a timer that runs once per weekday at the configured time.
 * @param options - time zone, update time, callback, and optional test timers.
 * @returns start and stop controls.
 */
export function createDailyScheduler(options: DailySchedulerOptions): DailyScheduler {
  const timers = options.timers ?? {
    now: () => new Date(),
    setTimer: (callback: () => void, delayMs: number) => setTimeout(callback, delayMs),
    clearTimer: (handle: unknown) => clearTimeout(handle as NodeJS.Timeout),
  }
  let handle: unknown
  let stopped = true

  const schedule = (): void => {
    if (stopped) return
    const now = timers.now()
    const target = nextUpdateAt(now, options.timeZone, options.updateTime)
    handle = timers.setTimer(() => {
      if (stopped) return
      void options.run()
        .catch((error: unknown) => options.onError?.(error))
        .finally(schedule)
    }, Math.max(1000, target.getTime() - now.getTime()))
  }

  return {
    start() {
      if (!stopped) return
      stopped = false
      schedule()
    },
    stop() {
      stopped = true
      if (handle !== undefined) timers.clearTimer(handle)
      handle = undefined
    },
  }
}

/**
 * Whether today's scheduled update has already passed in the exchange zone.
 * @param now - comparison instant.
 * @param timeZone - IANA time zone.
 * @param updateTime - `HH:MM` wall-clock time.
 * @returns true when today is a weekday and the update time has passed.
 */
export function updatePassedToday(now: Date, timeZone: string, updateTime: string): boolean {
  const { hour, minute } = parseUpdateTime(updateTime)
  const parts = zonedParts(now, timeZone)
  const today = wallTimeToInstant(parts.year, parts.month, parts.day, hour, minute, timeZone)
  return parts.weekday <= 4 && today.getTime() <= now.getTime()
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
