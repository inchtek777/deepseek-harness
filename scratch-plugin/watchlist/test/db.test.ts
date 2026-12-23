/** Membership, daily bars, metadata, and cascade removal in SQLite. */

import assert from 'node:assert/strict'
import { WatchlistDatabase } from '../src/db.ts'

const db = new WatchlistDatabase(':memory:')
const stock = { secid: '1.600519', code: '600519', name: '贵州茅台', kind: 'stock' as const, market: '沪A' }

assert.equal(db.list().length, 0)
assert.equal(db.add(stock), true)
assert.equal(db.add(stock), false)
const listed = db.list()
assert.equal(listed.length, 1)
assert.deepEqual(
  { secid: listed[0]?.secid, code: listed[0]?.code, kind: listed[0]?.kind, bars: listed[0]?.bars, firstDate: listed[0]?.firstDate },
  { secid: '1.600519', code: '600519', kind: 'stock', bars: 0, firstDate: null },
)

assert.equal(db.upsertBars('1.600519', [
  { date: '2025-01-02', open: 10, close: 11, high: 12, low: 9, volume: 1000 },
  { date: '2025-01-03', open: 11, close: 12, high: 13, low: 10, volume: 2000 },
]), 2)
assert.equal(db.upsertBars('1.600519', [
  { date: '2025-01-03', open: 11, close: 12.5, high: 13, low: 10, volume: 2500 },
]), 1)
const bars = db.history('1.600519', 10)
assert.equal(bars.length, 2)
assert.deepEqual(bars[1], { date: '2025-01-03', open: 11, close: 12.5, high: 13, low: 10, volume: 2500 })
assert.equal(db.history('1.600519', 1)[0]?.date, '2025-01-03')
const summarized = db.list()[0]
assert.equal(summarized?.bars, 2)
assert.equal(summarized?.firstDate, '2025-01-02')
assert.equal(summarized?.lastDate, '2025-01-03')

assert.equal(db.pruneBars('2025-01-03'), 1)
assert.equal(db.history('1.600519', 10).length, 1, 'bars before the rolling window are removed')
assert.equal(db.list()[0]?.firstDate, '2025-01-03')

assert.equal(db.meta('last_refresh_at'), undefined)
db.setMeta('last_refresh_at', '2026-12-23T08:30:00.000Z')
assert.equal(db.meta('last_refresh_at'), '2026-12-23T08:30:00.000Z')

assert.equal(db.remove('1.600519'), true)
assert.equal(db.remove('1.600519'), false)
assert.equal(db.list().length, 0)
assert.equal(db.history('1.600519', 10).length, 0, 'removal cascades to daily bars')
db.close()
console.log('db tests passed')
