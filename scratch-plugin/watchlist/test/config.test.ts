/** Config defaults and the values the routes cannot serve. */

import assert from 'node:assert/strict'
import { resolveConfig } from '../src/config.ts'
import type { QuoteFormat } from '../src/provider.ts'

const defaults = resolveConfig({})
assert.ok(defaults.databasePath.endsWith('/watchlist/watchlist.sqlite'))
assert.deepEqual({ ...defaults, databasePath: '<default>' }, {
  routeBase: '/plugins/watchlist',
  quoteFormat: 'tencent',
  quoteUrl: 'https://qt.gtimg.cn/',
  searchUrl: 'https://searchapi.eastmoney.com/api/suggest/get',
  searchToken: 'D43BF722C8E33BDC906FB84D85E326E8',
  timeoutMs: 8000,
  cacheTtlMs: 5000,
  refreshMs: 15000,
  databasePath: '<default>',
  historyUrl: 'https://q.stock.sohu.com/hisHq',
  historyYears: 15,
  historyTimeoutMs: 15000,
  historyRetries: 2,
  fundamentalsUrl: 'https://datacenter-web.eastmoney.com/api/data/v1/get',
  fundamentalsTimeoutMs: 10000,
  fundamentalsCacheTtlMs: 21600000,
  fundamentalsRetries: 1,
  metricsRefreshMs: 300000,
  updateTime: '16:30',
  timeZone: 'Asia/Shanghai',
})

assert.equal(resolveConfig({ routeBase: '/finance/watch' }).routeBase, '/finance/watch')
assert.deepEqual(
  (({ quoteFormat, quoteUrl }) => ({ quoteFormat, quoteUrl }))(resolveConfig({ quoteFormat: 'eastmoney' })),
  { quoteFormat: 'eastmoney', quoteUrl: 'https://push2.eastmoney.com/api/qt/ulist.np/get' },
)
assert.throws(() => resolveConfig({ quoteFormat: 'sina' as QuoteFormat }), /quoteFormat/)
assert.throws(() => resolveConfig({ routeBase: 'plugins/watchlist' }), /routeBase/)
assert.throws(() => resolveConfig({ routeBase: '/plugins/watchlist/' }), /routeBase/)
assert.throws(() => resolveConfig({ routeBase: '/' }), /routeBase/)
assert.throws(() => resolveConfig({ routeBase: '/plugins/watchlist?x=1' }), /routeBase/)
assert.throws(() => resolveConfig({ quoteUrl: 'ftp://example.com/quotes' }), /HTTP/)
assert.throws(() => resolveConfig({ quoteUrl: 'not a url' }), /URL/)
assert.throws(() => resolveConfig({ searchToken: ' ' }), /searchToken/)
assert.throws(() => resolveConfig({ timeoutMs: 999 }), /timeoutMs/)
assert.throws(() => resolveConfig({ refreshMs: 1000 }), /refreshMs/)
assert.throws(() => resolveConfig({ databasePath: ' ' }), /databasePath/)
assert.throws(() => resolveConfig({ historyYears: 0 }), /historyYears/)
assert.throws(() => resolveConfig({ historyYears: 31 }), /historyYears/)
assert.throws(() => resolveConfig({ historyUrl: 'ftp://example.com/history' }), /historyUrl/)
assert.throws(() => resolveConfig({ historyRetries: -1 }), /historyRetries/)
assert.throws(() => resolveConfig({ historyRetries: 6 }), /historyRetries/)
assert.throws(() => resolveConfig({ fundamentalsUrl: 'ftp://example.com' }), /fundamentalsUrl/)
assert.throws(() => resolveConfig({ fundamentalsTimeoutMs: 999 }), /fundamentalsTimeoutMs/)
assert.throws(() => resolveConfig({ fundamentalsCacheTtlMs: -1 }), /fundamentalsCacheTtlMs/)
assert.throws(() => resolveConfig({ fundamentalsRetries: 6 }), /fundamentalsRetries/)
assert.throws(() => resolveConfig({ metricsRefreshMs: 1000 }), /metricsRefreshMs/)
assert.throws(() => resolveConfig({ updateTime: '25:00' }), /updateTime/)
assert.throws(() => resolveConfig({ timeZone: 'Mars/Olympus' }), /timeZone/)
assert.equal(resolveConfig({ timeoutMs: 60000 }).timeoutMs, 60000)
assert.equal(resolveConfig({ databasePath: ':memory:' }).databasePath, ':memory:')
assert.equal(resolveConfig({ historyYears: 30 }).historyYears, 30)
assert.equal(resolveConfig({ historyRetries: 5 }).historyRetries, 5)
assert.equal(resolveConfig({ fundamentalsRetries: 5 }).fundamentalsRetries, 5)
assert.equal(resolveConfig({ metricsRefreshMs: 60000 }).metricsRefreshMs, 60000)
assert.equal(resolveConfig({ updateTime: '16:30', timeZone: 'Asia/Shanghai' }).updateTime, '16:30')
console.log('config tests passed')
