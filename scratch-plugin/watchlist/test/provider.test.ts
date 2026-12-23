/** Search and quote normalization against recorded provider payloads. */

import assert from 'node:assert/strict'
import { normalizeQuotes, normalizeSearch, normalizeTencentQuotes, parseSecids, toTencentCode } from '../src/provider.ts'

assert.deepEqual(parseSecids('1.600519, 0.000001,1.600519'), ['1.600519', '0.000001'])
assert.throws(() => parseSecids(null), /at least one/)
assert.throws(() => parseSecids(''), /at least one/)
assert.throws(() => parseSecids('600519'), /invalid secid/)
assert.throws(() => parseSecids('1.600519,evil'), /invalid secid/)
assert.throws(() => parseSecids('1.1,1.2', 1), /at most 1/)

const search = normalizeSearch({
  QuotationCodeTable: {
    Data: [
      { Code: '600519', Name: '贵州茅台', Classify: 'AStock', QuoteID: '1.600519', SecurityTypeName: '沪A' },
      { Code: '000001', Name: '上证指数', Classify: 'Index', QuoteID: '1.000001', SecurityTypeName: '指数' },
      { Code: '510300', Name: '沪深300ETF', Classify: 'Fund', QuoteID: '1.510300', SecurityTypeName: '基金' },
      { Code: '005827', Name: '易方达蓝筹精选混合A', Classify: 'OTCFUND', QuoteID: '150.005827', SecurityTypeName: '基金' },
      { Code: 'BAD', Name: 'bad', Classify: 'AStock', QuoteID: 'not-a-secid' },
      null,
    ],
  },
}, 10)
assert.deepEqual(search.map(item => item.kind), ['stock', 'index', 'fund', 'fund'])
assert.deepEqual(search[0], { secid: '1.600519', code: '600519', name: '贵州茅台', kind: 'stock', market: '沪A' })
assert.equal(normalizeSearch({}, 10).length, 0)
assert.equal(normalizeSearch({ QuotationCodeTable: { Data: [] } }, 1).length, 0)
assert.equal(normalizeSearch({ QuotationCodeTable: { Data: [{ Code: '1', Name: 'a', Classify: 'AStock', QuoteID: '1.1' }] } }, 1).length, 1)

const quotes = normalizeQuotes({
  data: {
    diff: [
      { f12: '600519', f13: 1, f14: '贵州茅台', f2: 1536.55, f3: 0.43, f4: 6.55, f9: 23.4, f164: 23.37, f23: 7.07, f20: 1.92e12, f21: 1.91e12 },
      { f12: '005827', f13: 150, f14: '易方达蓝筹精选混合A', f2: 1.3742, f3: -0.14, f4: -0.0019 },
      { f12: '000001', f13: 1, f14: '上证指数' },
      { f13: 1, f14: 'bad' },
      null,
    ],
  },
})
assert.equal(quotes.length, 3)
assert.deepEqual(quotes[0], {
  secid: '1.600519', code: '600519', name: '贵州茅台', price: 1536.55, change: 6.55, changePct: 0.43,
  pe: 23.37, pb: 7.07, totalMarketCap: 1.92e12, floatMarketCap: 1.91e12,
})
assert.deepEqual(quotes[1], {
  secid: '150.005827', code: '005827', name: '易方达蓝筹精选混合A', price: 1.3742, change: -0.0019, changePct: -0.14,
  pe: null, pb: null, totalMarketCap: null, floatMarketCap: null,
})
assert.equal(quotes[2]?.price, null)
assert.equal(normalizeQuotes({ data: null }).length, 0)

assert.equal(toTencentCode('1.600519'), 'sh600519')
assert.equal(toTencentCode('0.000001'), 'sz000001')
assert.equal(toTencentCode('116.00700'), 'hk00700')
assert.equal(toTencentCode('150.005827'), undefined)
assert.equal(toTencentCode('no-dot'), undefined)

const tencent = normalizeTencentQuotes([
  'v_sh600519="1~贵州茅台~600519~1538.07~1530.00~1527.00~22639~11940~10695~1537.33~1~1537.32~1~1537.30~1~1537.27~1~1537.25~4~1538.00~1~1538.07~1~1538.28~1~1538.40~30~1538.49~2~~20261223142853~8.07~0.53~1539.75~1519.11~1538.07/22639/3465251115~22639~346525~0.18~23.40~~1539.75~1519.11~1.35~19227.13~19227.13~8.04~1683.00~1377.00~0.85~-27~1530.68~22.37~23.36~~~-0.11~346525.1115~0.0000~0~   A~GP-A~16.21~3.34~3.49~30.29~26.74~1539.75~1125.41~2.72~6.13~25.23~1250081601~1250081601~-62.79~10.15~1250081601~~~13.57~-0.06~~CNY~0~___D__F__N~1538.50~-11~";',
  'v_sh000001="1~上证指数~000001~3575.49~3603.06~3592.74~336973830~0~0~0.00~0~0.00~0~0.00~0~0.00~0~0.00~0~0.00~0~0.00~0~0.00~0~0.00~0~0.00~0~~20261223142854~-27.57~-0.77~3606.91~3568.37~3575.49/336973830/506242801956~336973830~50624280~0.69~16.29~~3606.91~3568.37~1.07~565019.02~626277.60~0.00~-1~-1~0.94~0~3592.57~~~~~~50624280.1956~0.0000~0~ ~ZS~-9.91~-1.29~~~~4258.86~3455.04~-1.64~2.85~-9.53~4869547553174~~-21.76~-8.13~4869547553174~~~-8.79~0.04~~CNY~0~~0.00~0~";',
  'v_sh510300="1~沪深300ETF华泰柏瑞~510300~4.003~4.032~4.028~11465737~3109498~8355583~4.002~13785~4.001~41395~4.000~158213~3.999~58300~3.998~30196~4.003~11379~4.004~11238~4.005~11765~4.006~14467~4.007~45007~~20261223142859~-0.029~-0.72~4.041~3.993~4.003/11465737/4610135967~11465737~461014~1.70~~~4.041~3.993~1.19~2695.38~2695.38~0.00~4.435~3.629~0.54~208033~4.021~~~~~~461013.5967~0.0000~0~   A~ETF~-13.54~-1.67~~~~5.095~3.952~-1.62~0.83~-13.22~67333987700~67333987700~52.57~-10.31~67333987700~-0.08~4.0064~-13.30~0.02~4.0348~CNY~0~___D__F__N~4.009~-94885~";',
  'v_usAAPL="1~Apple~AAPL~0.00~0.00~0.00~~";',
  'garbage',
].join('\n'))
assert.deepEqual(tencent[0], {
  secid: '1.600519', code: '600519', name: '贵州茅台', price: 1538.07, change: 8.07, changePct: 0.53,
  pe: 23.4, pb: 8.04, totalMarketCap: 1.922713e12, floatMarketCap: 1.922713e12,
})
assert.equal(tencent[1]?.secid, '1.000001')
assert.equal(tencent[1]?.price, 3575.49)
assert.equal(tencent[1]?.change, -27.57)
assert.equal(tencent[2]?.secid, '1.510300')
assert.equal(tencent[2]?.changePct, -0.72)
assert.equal(tencent.length, 3)
console.log('provider tests passed')
