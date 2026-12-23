/**
 * Eastmoney-compatible search and quote normalization, kept independent of the
 * HTTP carrier so the mappings stay testable.
 *
 * @module dsh-watchlist/provider
 */

/** Security classes the watchlist distinguishes. */
export type SecurityKind = 'stock' | 'index' | 'fund'

/** Quote response formats the Host route can normalize. */
export type QuoteFormat = 'tencent' | 'eastmoney'

/** One search result the browser may add. */
export interface SecurityCandidate {
  /** Provider secid: market number, dot, code. */
  secid: string
  /** Exchange or fund code shown to the user. */
  code: string
  /** Display name. */
  name: string
  kind: SecurityKind
  /** Provider market label, such as 沪A or 基金. */
  market: string
}

/** One quote row; values the provider omits stay null. */
export interface QuoteRow {
  secid: string
  code: string
  name: string
  price: number | null
  change: number | null
  changePct: number | null
  /** Provider PE, used only when financial reports are unavailable. */
  pe: number | null
  /** Provider PB, used only when financial reports are unavailable. */
  pb: number | null
  /** Total market capitalization in yuan. */
  totalMarketCap: number | null
  /** Free-float market capitalization in yuan. */
  floatMarketCap: number | null
}

/** Provider secid: market number, dot, code (US tickers may contain letters). */
export const SECID_PATTERN = /^\d{1,3}\.[0-9A-Za-z._-]{1,24}$/

/**
 * Parse and deduplicate a comma-separated secid query.
 * @param value - raw `secids` query value.
 * @param max - largest accepted list length.
 * @returns unique secids in request order.
 * @throws Error when the list is empty, too long, or contains an invalid secid.
 */
export function parseSecids(value: string | null, max = 100): string[] {
  if (value === null || value.trim() === '') throw new Error('secids must list at least one security')
  const secids = [...new Set(value.split(',').map(entry => entry.trim()).filter(entry => entry !== ''))]
  if (secids.length > max) throw new Error(`secids must list at most ${max} securities`)
  for (const secid of secids) {
    if (!SECID_PATTERN.test(secid)) throw new Error(`invalid secid: ${secid}`)
  }
  return secids
}

/**
 * Normalize a search response, skipping malformed and unsupported rows.
 * @param payload - provider JSON.
 * @param limit - largest result count.
 * @returns candidates in provider order.
 */
export function normalizeSearch(payload: unknown, limit: number): SecurityCandidate[] {
  const data = record(record(payload)?.QuotationCodeTable)?.Data
  if (!Array.isArray(data)) return []
  const candidates: SecurityCandidate[] = []
  for (const raw of data) {
    const row = record(raw)
    if (row === undefined) continue
    const candidate = normalizeCandidate(row)
    if (candidate !== undefined) candidates.push(candidate)
    if (candidates.length === limit) break
  }
  return candidates
}

/**
 * Normalize a quote response, skipping malformed rows.
 * @param payload - provider JSON.
 * @returns quote rows in provider order.
 */
export function normalizeQuotes(payload: unknown): QuoteRow[] {
  const diff = record(record(payload)?.data)?.diff
  if (!Array.isArray(diff)) return []
  const rows: QuoteRow[] = []
  for (const raw of diff) {
    const row = record(raw)
    if (row === undefined) continue
    const code = typeof row.f12 === 'string' ? row.f12 : undefined
    const market = typeof row.f13 === 'number' || typeof row.f13 === 'string' ? String(row.f13) : undefined
    const name = typeof row.f14 === 'string' ? row.f14 : undefined
    if (code === undefined || market === undefined || name === undefined) continue
    const secid = `${market}.${code}`
    if (!SECID_PATTERN.test(secid)) continue
    rows.push({
      secid,
      code,
      name,
      price: finite(row.f2),
      change: finite(row.f4),
      changePct: finite(row.f3),
      pe: finite(row.f164) ?? finite(row.f9),
      pb: finite(row.f23),
      totalMarketCap: finite(row.f20),
      floatMarketCap: finite(row.f21),
    })
  }
  return rows
}

/**
 * Map a provider secid to a Tencent quote code.
 * @param secid - provider secid, such as `1.600519`.
 * @returns Tencent code, such as `sh600519`; undefined for unsupported markets.
 */
export function toTencentCode(secid: string): string | undefined {
  const dot = secid.indexOf('.')
  if (dot === -1) return undefined
  const prefix = TENCENT_PREFIXES[secid.slice(0, dot)]
  return prefix === undefined ? undefined : `${prefix}${secid.slice(dot + 1)}`
}

/**
 * Normalize a GBK-decoded Tencent quote payload, skipping malformed rows.
 * @param text - response body as `v_<code>="<fields>";` lines.
 * @returns quote rows in payload order.
 */
export function normalizeTencentQuotes(text: string): QuoteRow[] {
  const rows: QuoteRow[] = []
  for (const line of text.split(/[\r\n]+/)) {
    const match = /^v_([a-z]{2})([0-9A-Za-z.]+)="([^"]*)";?$/.exec(line.trim())
    if (match === null) continue
    const prefix = match[1]
    const body = match[3]
    if (prefix === undefined || body === undefined) continue
    const market = TENCENT_MARKETS[prefix]
    if (market === undefined) continue
    const fields = body.split('~')
    if (fields.length < 33) continue
    const [, name = '', code = ''] = fields
    if (name === '' || code === '') continue
    const secid = `${market}.${code}`
    if (!SECID_PATTERN.test(secid)) continue
    rows.push({
      secid,
      code,
      name,
      price: decimal(fields[3]),
      change: decimal(fields[31]),
      changePct: decimal(fields[32]),
      pe: decimal(fields[39]),
      pb: decimal(fields[46]),
      totalMarketCap: scaled(decimal(fields[45]), 1e8),
      floatMarketCap: scaled(decimal(fields[44]), 1e8),
    })
  }
  return rows
}

/** Tencent exchange prefixes keyed by provider market number. */
const TENCENT_PREFIXES: Record<string, string> = { '0': 'sz', '1': 'sh', '116': 'hk' }

/** Provider market numbers keyed by Tencent exchange prefix. */
const TENCENT_MARKETS: Record<string, string> = { sz: '0', sh: '1', hk: '116' }

function normalizeCandidate(row: Record<string, unknown>): SecurityCandidate | undefined {
  const secid = typeof row.QuoteID === 'string' ? row.QuoteID : undefined
  const code = typeof row.Code === 'string' ? row.Code : undefined
  const name = typeof row.Name === 'string' ? row.Name : undefined
  if (secid === undefined || code === undefined || name === undefined || !SECID_PATTERN.test(secid)) return undefined
  const classify = typeof row.Classify === 'string' ? row.Classify : ''
  const kind: SecurityKind = classify === 'Index'
    ? 'index'
    : classify === 'Fund' || classify === 'OTCFUND' ? 'fund' : 'stock'
  return {
    secid,
    code,
    name,
    kind,
    market: typeof row.SecurityTypeName === 'string' ? row.SecurityTypeName : '',
  }
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function decimal(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function scaled(value: number | null, factor: number): number | null {
  return value === null || value <= 0 ? null : value * factor
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}
