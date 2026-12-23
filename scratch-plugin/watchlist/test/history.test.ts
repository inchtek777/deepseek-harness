/** Sohu history normalization and secid mapping. */

import assert from 'node:assert/strict'
import { addDays, subtractYears } from '../src/clock.ts'
import { fetchHistoryRange, parseSohuHistory, toSohuCode } from '../src/history.ts'

const payload = [{
  status: 0,
  hq: [
    ['2026-12-22', '1500.00', '1530.00', '29.07', '1.94%', '1494.00', '1533.00', '37488', '568536.38'],
    ['2026-12-21', '1517.17', '1500.93', '-15.51', '-1.02%', '1492.10', '1526.50', '30000', '450000.00'],
    ['bad-date', '1', '2', '3', '4%', '5', '6', '7', '8'],
    ['2026-12-18', '1', 'x', '3', '4%', '5', '6', '7', '8'],
  ],
}]
const bars = parseSohuHistory(payload)
assert.deepEqual(bars.map(bar => bar.date), ['2026-12-21', '2026-12-22'])
assert.deepEqual(bars[1], {
  date: '2026-12-22', open: 1500, close: 1530, high: 1533, low: 1494, volume: 37488,
})
assert.equal(parseSohuHistory({ status: 2, msg: 'stock code non-existent' }).length, 0)
assert.equal(parseSohuHistory([]).length, 0)
assert.equal(parseSohuHistory(null).length, 0)

assert.equal(toSohuCode('1.600519', 'stock'), 'cn_600519')
assert.equal(toSohuCode('1.510300', 'fund'), 'cn_510300')
assert.equal(toSohuCode('1.000001', 'index'), 'zs_000001')
assert.equal(toSohuCode('0.000001', 'index'), 'zs_000001')
assert.equal(toSohuCode('0.300750', 'stock'), 'cn_300750')
assert.equal(toSohuCode('116.00700', 'stock'), undefined)
assert.equal(toSohuCode('150.005827', 'fund'), undefined)
assert.equal(toSohuCode('no-dot', 'stock'), undefined)


const originalFetch = globalThis.fetch
try {
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return calls === 1
      ? new Response('busy', { status: 503 })
      : new Response(JSON.stringify(payload), { status: 200 })
  }
  const retried = await fetchHistoryRange(
    { historyUrl: 'https://example.com/hisHq', historyTimeoutMs: 1000, historyRetries: 1 },
    '1.600519', 'stock', '2011-12-23', '2026-12-23',
  )
  assert.equal(calls, 2, 'one transient 503 is retried')
  assert.deepEqual(retried.map(bar => bar.date), ['2026-12-21', '2026-12-22'])

  calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return new Response('missing', { status: 404 })
  }
  await assert.rejects(
    fetchHistoryRange(
      { historyUrl: 'https://example.com/hisHq', historyTimeoutMs: 1000, historyRetries: 2 },
      '1.600519', 'stock', '2011-12-23', '2026-12-23',
    ),
    /HTTP 404/,
  )
  assert.equal(calls, 1, 'a permanent 404 is not retried')
} finally {
  globalThis.fetch = originalFetch
}

assert.equal(subtractYears('2024-02-29', 1), '2023-02-28')
assert.equal(subtractYears('2026-12-23', 15), '2011-12-23')
assert.equal(addDays('2026-12-31', 1), '2027-01-01')
console.log('history tests passed')
