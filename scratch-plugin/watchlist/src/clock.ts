/**
 * Calendar helpers shared by the daily scheduler and history backfill. Every
 * wall-clock decision uses the configured IANA time zone, so a server running
 * in UTC still updates at the exchange's 16:30.
 *
 * @module dsh-watchlist/clock
 */

/** Wall-clock fields of one instant in a time zone. */
export interface ZonedParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
  /** Monday through Sunday, 0-6. */
  weekday: number
}

const WEEKDAYS: Record<string, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }

/**
 * Read the wall-clock fields of an instant in a time zone.
 * @param date - instant to format.
 * @param timeZone - IANA time zone.
 * @returns the fields, with Monday as weekday 0.
 */
export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const parts = formatter(timeZone).formatToParts(date)
  const read = (type: string): string => parts.find(part => part.type === type)?.value ?? ''
  const weekday = WEEKDAYS[read('weekday')]
  if (weekday === undefined) throw new Error(`unsupported weekday from ${timeZone}`)
  return {
    year: Number(read('year')),
    month: Number(read('month')),
    day: Number(read('day')),
    hour: Number(read('hour')),
    minute: Number(read('minute')),
    second: Number(read('second')),
    weekday,
  }
}

/**
 * Format an instant as a `YYYY-MM-DD` exchange date.
 * @param date - instant to format.
 * @param timeZone - IANA time zone.
 * @returns the calendar date in that zone.
 */
export function zonedDate(date: Date, timeZone: string): string {
  const parts = zonedParts(date, timeZone)
  return `${String(parts.year).padStart(4, '0')}-${pad(parts.month)}-${pad(parts.day)}`
}

/**
 * Convert a wall-clock time in a time zone to its UTC instant.
 * @param year - four-digit year.
 * @param month - 1-12.
 * @param day - day of month.
 * @param hour - 0-23.
 * @param minute - 0-59.
 * @param timeZone - IANA time zone.
 * @returns the corresponding instant.
 */
export function wallTimeToInstant(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const target = Date.UTC(year, month - 1, day, hour, minute)
  let guess = target
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = zonedParts(new Date(guess), timeZone)
    const actual = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
    const delta = target - actual
    if (delta === 0) break
    guess += delta
  }
  return new Date(guess)
}

/**
 * Add whole days to a `YYYY-MM-DD` date.
 * @param isoDate - source date.
 * @param days - signed day count.
 * @returns the shifted calendar date.
 */
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = parseDate(isoDate)
  const shifted = new Date(Date.UTC(year, month - 1, day + days))
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
}

/**
 * Subtract whole years from a `YYYY-MM-DD` date, clamping 29 February.
 * @param isoDate - source date.
 * @param years - positive year count.
 * @returns the shifted calendar date.
 */
export function subtractYears(isoDate: string, years: number): string {
  const [year, month, day] = parseDate(isoDate)
  const shifted = new Date(Date.UTC(year - years, month - 1, day))
  if (shifted.getUTCMonth() !== month - 1) return `${year - years}-${pad(month)}-${pad(28)}`
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`
}

/**
 * Add whole years to a `YYYY-MM-DD` date, clamping 29 February.
 * @param isoDate - source date.
 * @param years - signed year count.
 * @returns the shifted calendar date.
 */
export function addYears(isoDate: string, years: number): string {
  return subtractYears(isoDate, -years)
}

/**
 * Parse an update time such as `16:30`.
 * @param value - `HH:MM` text.
 * @returns hour and minute.
 * @throws Error when the text is not a valid time of day.
 */
export function parseUpdateTime(value: string): { hour: number; minute: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (match === null) throw new Error(`updateTime must be HH:MM: ${JSON.stringify(value)}`)
  const hour = Number(match[1])
  const minute = Number(match[2])
  return { hour, minute }
}

function formatter(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  })
}

function parseDate(isoDate: string): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (match === null) throw new Error(`invalid date: ${JSON.stringify(isoDate)}`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}
