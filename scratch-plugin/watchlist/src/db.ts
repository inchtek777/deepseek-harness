/**
 * SQLite persistence for watchlist membership and daily bars. The database is
 * plugin-owned and opened directly through Node's built-in SQLite driver, so the
 * Harness storage routing and schemas stay untouched.
 *
 * @module dsh-watchlist/db
 */

import { chmodSync, existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import type { SecurityKind } from './provider.ts'

/** One watched security with its persisted history summary. */
export interface WatchlistItem {
  secid: string
  code: string
  name: string
  kind: SecurityKind
  market: string
  createdAt: string
  /** Stored daily bars for this security. */
  bars: number
  /** Oldest stored trade date, or null when nothing is stored yet. */
  firstDate: string | null
  /** Newest stored trade date, or null when nothing is stored yet. */
  lastDate: string | null
}

/** One daily OHLCV bar. */
export interface DailyBar {
  date: string
  open: number
  close: number
  high: number
  low: number
  volume: number
}

/** Fields accepted when adding a watched security. */
export interface NewWatchlistItem {
  secid: string
  code: string
  name: string
  kind: SecurityKind
  market: string
}

/** Current schema version stored in `PRAGMA user_version`. */
const SCHEMA_VERSION = 1

/**
 * One SQLite file holding membership, daily bars, and refresh metadata.
 */
export class WatchlistDatabase {
  private readonly db: DatabaseSync
  private closed = false

  /**
   * Open or create the database and install the schema.
   * @param path - database file path, or `:memory:` for tests.
   * @throws Error when the database layout predates this plugin or SQLite fails.
   */
  constructor(path: string) {
    const memory = path === ':memory:'
    if (!memory) {
      const created = !existsSync(path)
      mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
      this.db = new DatabaseSync(path, { timeout: 5000 })
      if (created) chmodSync(path, 0o600)
    } else {
      this.db = new DatabaseSync(path)
    }
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
    if (!memory) this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;')
    this.installSchema()
  }

  /**
   * List watched securities with their stored history range.
   * @returns items in insertion order.
   */
  list(): WatchlistItem[] {
    const rows = this.db.prepare(`
      SELECT i.secid, i.code, i.name, i.kind, i.market, i.created_at,
             COUNT(b.trade_date) AS bars,
             MIN(b.trade_date) AS first_date,
             MAX(b.trade_date) AS last_date
      FROM watchlist_items i
      LEFT JOIN daily_bars b ON b.secid = i.secid
      GROUP BY i.secid
      ORDER BY i.created_at, i.secid
    `).all()
    return rows.map(row => ({
      secid: text(row['secid']),
      code: text(row['code']),
      name: text(row['name']),
      kind: kindOf(row['kind']),
      market: text(row['market']),
      createdAt: text(row['created_at']),
      bars: count(row['bars']),
      firstDate: nullableText(row['first_date']),
      lastDate: nullableText(row['last_date']),
    }))
  }

  /**
   * Insert one watched security.
   * @param item - validated security fields.
   * @returns false when the secid is already watched.
   */
  add(item: NewWatchlistItem): boolean {
    const result = this.db.prepare(`
      INSERT OR IGNORE INTO watchlist_items (secid, code, name, kind, market, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(item.secid, item.code, item.name, item.kind, item.market, new Date().toISOString())
    return Number(result.changes) > 0
  }

  /**
   * Remove one watched security and its stored bars.
   * @param secid - provider secid.
   * @returns true when a row was removed.
   */
  remove(secid: string): boolean {
    const result = this.db.prepare('DELETE FROM watchlist_items WHERE secid = ?').run(secid)
    return Number(result.changes) > 0
  }

  /**
   * Read the newest daily bars for one security, oldest first.
   * @param secid - provider secid.
   * @param days - largest number of bars to return.
   * @returns bars in ascending trade-date order.
   */
  history(secid: string, days: number): DailyBar[] {
    const rows = this.db.prepare(`
      SELECT trade_date, open, close, high, low, volume FROM (
        SELECT trade_date, open, close, high, low, volume
        FROM daily_bars WHERE secid = ?
        ORDER BY trade_date DESC LIMIT ?
      ) ORDER BY trade_date ASC
    `).all(secid, days)
    return rows.map(row => ({
      date: text(row['trade_date']),
      open: finite(row['open']),
      close: finite(row['close']),
      high: finite(row['high']),
      low: finite(row['low']),
      volume: finite(row['volume']),
    }))
  }

  /**
   * Insert or update daily bars in one transaction.
   * @param secid - provider secid.
   * @param bars - bars to store; duplicate dates are replaced.
   * @returns number of rows written.
   */
  upsertBars(secid: string, bars: readonly DailyBar[]): number {
    if (bars.length === 0) return 0
    const statement = this.db.prepare(`
      INSERT INTO daily_bars (secid, trade_date, open, close, high, low, volume)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(secid, trade_date) DO UPDATE SET
        open = excluded.open, close = excluded.close, high = excluded.high,
        low = excluded.low, volume = excluded.volume
    `)
    this.db.exec('BEGIN')
    try {
      for (const bar of bars) {
        statement.run(secid, bar.date, bar.open, bar.close, bar.high, bar.low, bar.volume)
      }
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return bars.length
  }

  /**
   * Delete daily bars older than one trade date.
   * @param beforeDate - first date to keep, as `YYYY-MM-DD`.
   * @returns number of removed rows.
   */
  pruneBars(beforeDate: string): number {
    const result = this.db.prepare('DELETE FROM daily_bars WHERE trade_date < ?').run(beforeDate)
    return Number(result.changes)
  }

  /**
   * Read one metadata value.
   * @param key - metadata key.
   * @returns stored value, or undefined when absent.
   */
  meta(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key)
    return row === undefined ? undefined : text(row['value'])
  }

  /**
   * Store one metadata value.
   * @param key - metadata key.
   * @param value - value to persist.
   */
  setMeta(key: string, value: string): void {
    this.db.prepare(`
      INSERT INTO meta (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(key, value)
  }

  /** Close the database connection. */
  close(): void {
    if (this.closed) return
    this.closed = true
    this.db.close()
  }

  private installSchema(): void {
    const versionRow = this.db.prepare('PRAGMA user_version').get()
    const version = versionRow === undefined ? 0 : count(versionRow['user_version'])
    if (version !== 0 && version !== SCHEMA_VERSION) {
      throw new Error(`watchlist database schema ${version} is not supported (expected ${SCHEMA_VERSION})`)
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS watchlist_items (
        secid TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('stock', 'index', 'fund')),
        market TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS daily_bars (
        secid TEXT NOT NULL REFERENCES watchlist_items(secid) ON DELETE CASCADE,
        trade_date TEXT NOT NULL,
        open REAL NOT NULL,
        close REAL NOT NULL,
        high REAL NOT NULL,
        low REAL NOT NULL,
        volume REAL NOT NULL,
        PRIMARY KEY (secid, trade_date)
      ) WITHOUT ROWID;
      CREATE INDEX IF NOT EXISTS daily_bars_date ON daily_bars(trade_date);
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      PRAGMA user_version = ${SCHEMA_VERSION};
    `)
  }
}

function text(value: unknown): string {
  if (typeof value !== 'string') throw new Error('watchlist database returned a non-text value')
  return value
}

function nullableText(value: unknown): string | null {
  return value === null || value === undefined ? null : text(value)
}

function finite(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('watchlist database returned a non-number')
  return value
}

function count(value: unknown): number {
  if (typeof value === 'bigint') return Number(value)
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('watchlist database returned a non-count')
  return value
}

function kindOf(value: unknown): SecurityKind {
  if (value === 'stock' || value === 'index' || value === 'fund') return value
  throw new Error(`watchlist database returned an invalid kind: ${String(value)}`)
}
