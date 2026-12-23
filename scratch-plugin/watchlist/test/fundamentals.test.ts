/** Financial-report mapping and security-code conversion. */

import assert from 'node:assert/strict'
import { fetchFinancialReports, parseFinancialReports, toSecucode } from '../src/fundamentals.ts'

assert.equal(toSecucode('1.600519'), '600519.SH')
assert.equal(toSecucode('0.000001'), '000001.SZ')
assert.equal(toSecucode('0.830799'), '830799.BJ')
assert.equal(toSecucode('116.00700'), undefined)
assert.equal(toSecucode('150.005827'), undefined)
assert.equal(toSecucode('no-dot'), undefined)

const parsed = parseFinancialReports({
  result: {
    pages: 3,
    data: [
      {
        REPORT_DATE: '2026-09-30 00:00:00', NOTICE_DATE: '2026-10-31 00:00:00',
        EPSJB: 51.53, KCFJCXSYJLR: 64324824599.18, ROEJQ: 24.47, BPS: 216.95,
        TOTAL_SHARE: 1250081601, A_FREE_SHARE: 1250081601, B_FREE_SHARE: 0,
      },
      {
        REPORT_DATE: '2026-06-30 00:00:00', NOTICE_DATE: '2026-08-15 00:00:00',
        EPSJB: 35.57, KCFJCXSYJLR: 44464207646.01, ROEJQ: 16.75, BPS: 200.99,
        TOTAL_SHARE: 1250081601, A_FREE_SHARE: 1200000000, B_FREE_SHARE: 5000000,
      },
      {
        REPORT_DATE: '2026-06-30 00:00:00', NOTICE_DATE: '2026-08-15 00:00:00',
        EPSJB: 35.6, KCFJCXSYJLR: 44464207646.01, ROEJQ: 16.8, BPS: 201,
        TOTAL_SHARE: 1250081601, A_FREE_SHARE: 1200000000, B_FREE_SHARE: 5000000,
      },
      { REPORT_DATE: 'bad', NOTICE_DATE: '2026-08-15 00:00:00', EPSJB: 1 },
      { REPORT_DATE: '2026-03-31 00:00:00', NOTICE_DATE: '2026-04-25 00:00:00', EPSJB: null },
      null,
    ],
  },
})
assert.equal(parsed.pages, 3)
assert.equal(parsed.reports.length, 3)
assert.deepEqual(parsed.reports.map(report => report.reportDate), ['2026-03-31', '2026-06-30', '2026-09-30'])
assert.deepEqual(parsed.reports[2], {
  reportDate: '2026-09-30', noticeDate: '2026-10-31',
  eps: 51.53, nonRecurringProfit: 64324824599.18, roe: 24.47, bps: 216.95,
  totalShares: 1250081601, floatShares: 1250081601,
})
assert.equal(parsed.reports[1]?.eps, 35.6, 'duplicate report dates keep the later row')
assert.equal(parsed.reports[1]?.floatShares, 1205000000)
assert.equal(parsed.reports[0]?.eps, null)
assert.equal(parseFinancialReports({ result: { pages: 1, data: [] } }).reports.length, 0)
assert.equal(parseFinancialReports({ result: null }).reports.length, 0)
assert.equal(parseFinancialReports(null).pages, 1)
const page = {
  result: {
    pages: 2,
    data: [{
      REPORT_DATE: '2026-09-30 00:00:00', NOTICE_DATE: '2026-10-31 00:00:00',
      EPSJB: 1, KCFJCXSYJLR: 1, ROEJQ: 1, BPS: 1, TOTAL_SHARE: 1, A_FREE_SHARE: 1, B_FREE_SHARE: 0,
    }],
  },
}
const originalFetch = globalThis.fetch
try {
  let calls = 0
  globalThis.fetch = async () => {
    calls += 1
    return calls === 1 ? new Response(JSON.stringify(page), { status: 200 }) : new Response('busy', { status: 503 })
  }
  const reports = await fetchFinancialReports({
    fundamentalsUrl: 'https://example.com/fundamentals',
    fundamentalsTimeoutMs: 1000,
    fundamentalsCacheTtlMs: 0,
    fundamentalsRetries: 0,
  }, '1.600519')
  assert.equal(calls, 2)
  assert.equal(reports.length, 1, 'page one survives a page-two failure')
} finally {
  globalThis.fetch = originalFetch
}
console.log('fundamentals tests passed')
