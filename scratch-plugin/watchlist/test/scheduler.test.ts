/** Daily update instants and timer wiring in the exchange time zone. */

import assert from 'node:assert/strict'
import { createDailyScheduler, lastUpdateAt, nextUpdateAt, updatePassedToday } from '../src/scheduler.ts'

const zone = 'Asia/Shanghai'
const at = (iso: string) => new Date(iso)

assert.equal(nextUpdateAt(at('2026-12-23T07:00:00Z'), zone, '16:30').toISOString(), '2026-12-23T08:30:00.000Z')
assert.equal(nextUpdateAt(at('2026-12-23T08:30:00Z'), zone, '16:30').toISOString(), '2026-12-24T08:30:00.000Z')
assert.equal(nextUpdateAt(at('2026-12-25T10:00:00Z'), zone, '16:30').toISOString(), '2026-12-28T08:30:00.000Z')
assert.equal(nextUpdateAt(at('2026-12-26T04:00:00Z'), zone, '16:30').toISOString(), '2026-12-28T08:30:00.000Z')
assert.equal(lastUpdateAt(at('2026-12-23T07:00:00Z'), zone, '16:30').toISOString(), '2026-12-22T08:30:00.000Z')
assert.equal(lastUpdateAt(at('2026-12-23T09:00:00Z'), zone, '16:30').toISOString(), '2026-12-23T08:30:00.000Z')
assert.equal(lastUpdateAt(at('2026-12-27T04:00:00Z'), zone, '16:30').toISOString(), '2026-12-25T08:30:00.000Z')
assert.equal(updatePassedToday(at('2026-12-23T07:00:00Z'), zone, '16:30'), false)
assert.equal(updatePassedToday(at('2026-12-23T09:00:00Z'), zone, '16:30'), true)
assert.equal(updatePassedToday(at('2026-12-26T09:00:00Z'), zone, '16:30'), false, 'Saturday never updates')

let now = at('2026-12-23T07:00:00Z')
const scheduled: { delay: number; fire: () => void }[] = []
let runs = 0
let finished = 0
const scheduler = createDailyScheduler({
  timeZone: zone,
  updateTime: '16:30',
  run: async () => { runs += 1 },
  onError: () => {},
  timers: {
    now: () => now,
    setTimer: (fire, delay) => { scheduled.push({ delay, fire }); return scheduled.length },
    clearTimer: () => {},
  },
})
scheduler.start()
assert.equal(scheduled.length, 1)
assert.equal(scheduled[0]?.delay, 90 * 60 * 1000)
now = at('2026-12-23T08:30:00Z')
scheduled[0]?.fire()
await Promise.resolve()
await Promise.resolve()
finished = runs
assert.equal(finished, 1)
assert.equal(scheduled.length, 2)
assert.equal(scheduled[1]?.delay, 24 * 60 * 60 * 1000)
scheduler.stop()
scheduled[1]?.fire()
await Promise.resolve()
assert.equal(runs, 1, 'a stopped scheduler does not run')
console.log('scheduler tests passed')
