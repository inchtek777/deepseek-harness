/**
 * Browser half of the watchlist bundle: a left-sidebar entry and main panel
 * for stock, index, and fund watchlists. Quotes and security search come from
 * the Host's same-origin routes; membership and daily bars live in the Host's
 * SQLite file so they survive browser changes and cache clearing.
 */

window.__ModuleLoader__.load({
  id: 'dsh-watchlist',
  meta() {
    return {
      stylesheets: {
        'dsh-watchlist.css': {
          text: () => `.dsh-watchlist-page {
  box-sizing: border-box;
  flex: 1 1 auto;
  min-width: 0;
  max-width: none;
  margin: 0;
  padding: 20px 24px 48px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--dsw-alias-label-primary);
}

.dsh-watchlist-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.dsh-watchlist-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  line-height: 1.3;
}

.dsh-watchlist-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--dsw-alias-label-secondary);
}

.dsh-watchlist-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dsh-watchlist-updated {
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}

.dsh-watchlist-button {
  appearance: none;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  padding: 6px 12px;
  font: inherit;
  font-size: 13px;
  line-height: 1.4;
  cursor: pointer;
}

.dsh-watchlist-button:hover:not(:disabled) {
  background: color-mix(in oklab, var(--dsw-alias-label-primary) 6%, transparent);
}

.dsh-watchlist-button:disabled {
  opacity: 0.5;
  cursor: default;
}

.dsh-watchlist-button:focus-visible,
.dsh-watchlist-search:focus-visible,
.dsh-watchlist-suggestion:focus-visible,
.dsh-watchlist-remove:focus-visible,
.dsh-watchlist-quick:focus-visible {
  outline: var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

.dsh-watchlist-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.dsh-watchlist-search-wrap {
  position: relative;
  flex: 1 1 260px;
  max-width: 380px;
}

.dsh-watchlist-search {
  box-sizing: border-box;
  width: 100%;
  height: 34px;
  padding: 0 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
}

.dsh-watchlist-search::placeholder {
  color: var(--dsw-alias-label-tertiary);
}

.dsh-watchlist-suggestions {
  position: absolute;
  z-index: 30;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  max-height: 320px;
  overflow: auto;
  padding: 4px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-l1, Canvas);
  box-shadow: var(--dsw-elevation-panel, 0 8px 24px rgb(0 0 0 / 18%));
}

.dsh-watchlist-suggestion {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 8px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  font: inherit;
  font-size: 13px;
  text-align: left;
  cursor: pointer;
}

.dsh-watchlist-suggestion[data-active='true'],
.dsh-watchlist-suggestion:hover {
  background: color-mix(in oklab, var(--dsw-alias-label-primary) 7%, transparent);
}

.dsh-watchlist-suggestion-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-watchlist-suggestion-code,
.dsh-watchlist-search-status {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}

.dsh-watchlist-search-status {
  padding: 8px;
}

.dsh-watchlist-notice {
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 13px;
  background: color-mix(in oklab, var(--dsw-alias-state-business-primary) 10%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-watchlist-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 13px;
  background: color-mix(in oklab, #d92d20 10%, transparent);
  color: var(--dsw-alias-label-primary);
}

.dsh-watchlist-table-wrap {
  overflow-x: auto;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
}

.dsh-watchlist-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}

.dsh-watchlist-table th {
  padding: 9px 14px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
}

.dsh-watchlist-table th:not(:first-child) {
  width: 1%;
}

.dsh-watchlist-table th.dsh-watchlist-num {
  text-align: right;
}

.dsh-watchlist-table td {
  padding: 11px 14px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
  vertical-align: middle;
}

.dsh-watchlist-table tbody tr:last-child td {
  border-bottom: 0;
}

.dsh-watchlist-table tbody tr:hover {
  background: color-mix(in oklab, var(--dsw-alias-label-primary) 4%, transparent);
}

.dsh-watchlist-name {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 120px;
}

.dsh-watchlist-name strong {
  font-weight: 500;
}

.dsh-watchlist-name span {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}

.dsh-watchlist-num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.dsh-watchlist-up {
  color: light-dark(#d92d20, #ff7a70);
}

.dsh-watchlist-down {
  color: light-dark(#087443, #4ade80);
}

.dsh-watchlist-flat {
  color: var(--dsw-alias-label-secondary);
}

.dsh-watchlist-remove {
  color: var(--dsw-alias-label-secondary);
}

.dsh-watchlist-remove:hover:not(:disabled) {
  color: var(--dsw-alias-label-primary);
  background: color-mix(in oklab, var(--dsw-alias-label-primary) 7%, transparent);
}

.dsh-watchlist-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 48px 24px;
  border: 0.5px dashed var(--dsw-alias-border-l2);
  border-radius: 12px;
  text-align: center;
}

.dsh-watchlist-empty h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.dsh-watchlist-empty p {
  margin: 0;
  max-width: 520px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--dsw-alias-label-secondary);
}

.dsh-watchlist-quick {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
}

.dsh-watchlist-quick button {
  appearance: none;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: transparent;
  color: inherit;
  padding: 5px 12px;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.dsh-watchlist-quick button:hover {
  background: color-mix(in oklab, var(--dsw-alias-label-primary) 6%, transparent);
}

.dsh-watchlist-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--dsw-alias-label-tertiary);
}

.dsh-watchlist-count {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary);
  font-variant-numeric: tabular-nums;
}

.dsh-watchlist-actions-cell {
  text-align: right;
  white-space: nowrap;
}

.dsh-watchlist-view,
.dsh-watchlist-remove {
  appearance: none;
  border: 0;
  padding: 2px 6px;
  border-radius: 6px;
  background: transparent;
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}

.dsh-watchlist-view {
  color: var(--dsw-alias-state-business-primary);
}

.dsh-watchlist-view:hover:not(:disabled) {
  background: color-mix(in oklab, var(--dsw-alias-state-business-primary) 8%, transparent);
}

.dsh-watchlist-view:disabled {
  color: var(--dsw-alias-label-tertiary);
  cursor: not-allowed;
}

.dsh-watchlist-chart-dialog[role='dialog'] {
  width: min(1080px, 100%);
  max-height: calc(100vh - 48px);
}

.dsh-watchlist-chart-content {
  min-height: 0;
  overflow-y: auto;
}

.dsh-watchlist-range-scroll {
  overflow-x: auto;
  padding-bottom: 2px;
}

.dsh-watchlist-range-tabs {
  min-width: 760px;
}

.dsh-watchlist-chart-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  margin-top: 12px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.dsh-watchlist-chart {
  display: block;
  width: 100%;
  height: auto;
  margin-top: 8px;
}

.dsh-watchlist-chart-state {
  padding: 64px 0;
  color: var(--dsw-alias-label-secondary);
  text-align: center;
}

.dsh-watchlist-chart-state p {
  margin: 0 0 12px;
}

.dsh-watchlist-candle-up {
  color: light-dark(#d92d20, #ff7a70);
}

.dsh-watchlist-candle-down {
  color: light-dark(#087443, #4ade80);
}

.dsh-watchlist-candle-flat {
  color: var(--dsw-alias-label-secondary);
}

.dsh-watchlist-candle-up rect,
.dsh-watchlist-candle-down rect,
.dsh-watchlist-candle-flat rect {
  fill: currentColor;
}

.dsh-watchlist-candle-up line,
.dsh-watchlist-candle-down line,
.dsh-watchlist-candle-flat line {
  stroke: currentColor;
}

@media (max-width: 1280px) {
  .dsh-watchlist-col-change,
  .dsh-watchlist-col-pe-nr,
  .dsh-watchlist-col-fcap,
  .dsh-watchlist-col-type {
    display: none;
  }
}

@media (max-width: 960px) {
  .dsh-watchlist-col-pe,
  .dsh-watchlist-col-pb,
  .dsh-watchlist-col-percentile,
  .dsh-watchlist-col-roe,
  .dsh-watchlist-col-mcap {
    display: none;
  }
}

@media (max-width: 640px) {
  .dsh-watchlist-page {
    padding: 16px 12px 40px;
  }

  .dsh-watchlist-header {
    flex-direction: column;
    align-items: stretch;
  }

  .dsh-watchlist-actions {
    justify-content: space-between;
  }

  .dsh-watchlist-col-change {
    display: none;
  }

  .dsh-watchlist-col-type {
    display: none;
  }
}`,
        },
      },
    }
  },
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { Modal, SegmentedTabs, Tag } = require('@deepseek-ai/dsh-client-ui-primitives')

    /** Dictionary namespace owned by this plugin. */
    const NS = 'watchlist'
    /** Main panel key and sidebar entry id; both must match. */
    const PANEL_ID = 'watchlist'
    /** Fallbacks when the Host advertisement is absent. */
    const DEFAULT_ROUTE = '/plugins/watchlist'
    const DEFAULT_REFRESH_MS = 15000
    const DEFAULT_METRICS_REFRESH_MS = 300000
    /** A quote request is skipped when no item exists. */
    const KINDS = ['stock', 'index', 'fund']

    const advertisement = (typeof globalThis === 'object' && globalThis.__DSH_WATCHLIST__) || {}
    const ROUTE = typeof advertisement.routeBase === 'string' ? advertisement.routeBase : DEFAULT_ROUTE
    const REFRESH_MS = typeof advertisement.refreshMs === 'number' ? advertisement.refreshMs : DEFAULT_REFRESH_MS
    const METRICS_REFRESH_MS = typeof advertisement.metricsRefreshMs === 'number' ? advertisement.metricsRefreshMs : DEFAULT_METRICS_REFRESH_MS

    const zh = {
      title: '自选股',
      subtitle: '股票、指数与基金的统一行情列表。',
      refresh: '刷新',
      refreshing: '刷新中…',
      updated: '更新于',
      searchPlaceholder: '搜索代码或名称，如 600519、上证指数、沪深300ETF',
      searchHint: '输入代码、名称或拼音首字母',
      searching: '搜索中…',
      noResults: '没有匹配的证券',
      searchError: '搜索暂时不可用',
      add: '添加',
      added: '已添加',
      duplicate: '已在自选列表中',
      saveError: '保存失败',
      listError: '自选列表加载失败',
      remove: '移除',
      removeAria: '移除',
      emptyTitle: '还没有自选',
      emptyBody: '搜索并添加股票、指数或基金。自选列表与日线数据保存在服务器 SQLite，不会发送到模型。',
      all: '全部',
      stock: '股票',
      index: '指数',
      fund: '基金',
      kindStock: '股票',
      kindIndex: '指数',
      kindFund: '基金',
      tableName: '名称 / 代码',
      tablePrice: '最新价',
      tableChangePct: '涨跌幅',
      tableChange: '涨跌额',
      tableType: '类型',
      tablePe: 'PE',
      tablePeNonRecurring: '扣非PE',
      tablePb: 'PB',
      tablePePercentile: 'PE分位',
      tableRoe: 'ROE',
      tableTotalMarketCap: '总市值',
      tableFloatMarketCap: '流通市值',
      tableYtd: '今年涨幅',
      tableAction: '',
      view: '查看',
      viewAria: '查看日线',
      close: '关闭',
      chartDescription: '日K蜡烛图',
      chartLoading: '正在加载日线…',
      chartError: '日线加载失败',
      chartEmpty: '暂无日线数据',
      chartUnsupported: '该品种没有可用的日线数据',
      chartBars: '个交易日',
      chartClose: '收盘',
      rangeLabel: '日线区间',
      range1m: '近1月',
      range3m: '近3月',
      range6m: '近6月',
      rangeYtd: '今年以来',
      range1y: '近1年',
      range2y: '近2年',
      range3y: '3年',
      range5y: '5年',
      range10y: '10年',
      peTitle: '市盈率（TTM）',
      peNonRecurringTitle: '扣非净利润 TTM 口径',
      pbTitle: '市净率（MRQ）',
      pePercentileTitle: '当前 PE 在近 15 年日线 PE 中的分位',
      pePercentileDetail: '当前 PE 在 {since} 起 {count} 个交易日中的分位',
      roeTitle: '最新报告期加权 ROE',
      marketCapTitle: '按最新价格与财务报告股本计算',
      ytdTitle: '年初至今涨跌幅',
      quoteError: '行情暂时不可用',
      quoteErrorHint: '已保留上次数据，稍后会自动重试。',
      retry: '重试',
      loading: '加载行情…',
      tabsLabel: '自选股分类',
      historySyncing: '日线同步中…',
      localNote: '自选列表与日线数据保存在服务器 SQLite；行情来自配置的公开接口，投资决策请自行核实。',
    }

    const en = {
      title: 'Watchlist',
      subtitle: 'Stocks, indices, and funds in one quote table.',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      updated: 'Updated',
      searchPlaceholder: 'Search a code or name, e.g. 600519 or CSI 300 ETF',
      searchHint: 'Enter a code, name, or pinyin initials',
      searching: 'Searching…',
      noResults: 'No matching security',
      searchError: 'Search is unavailable right now',
      add: 'Add',
      added: 'Added',
      duplicate: 'Already in the watchlist',
      saveError: 'Could not save',
      listError: 'Could not load the watchlist',
      remove: 'Remove',
      removeAria: 'Remove',
      emptyTitle: 'No watched securities yet',
      emptyBody: 'Search and add stocks, indices, or funds. Membership and daily bars live in server SQLite and are never sent to the model.',
      all: 'All',
      stock: 'Stocks',
      index: 'Indices',
      fund: 'Funds',
      kindStock: 'Stock',
      kindIndex: 'Index',
      kindFund: 'Fund',
      tableName: 'Name / code',
      tablePrice: 'Price',
      tableChangePct: 'Change',
      tableChange: 'Change',
      tableType: 'Type',
      tablePe: 'PE',
      tablePeNonRecurring: 'PE ex-NRI',
      tablePb: 'PB',
      tablePePercentile: 'PE percentile',
      tableRoe: 'ROE',
      tableTotalMarketCap: 'Market cap',
      tableFloatMarketCap: 'Float cap',
      tableYtd: 'YTD',
      tableAction: '',
      view: 'View',
      viewAria: 'View daily chart',
      close: 'Close',
      chartDescription: 'Daily candlestick chart',
      chartLoading: 'Loading daily bars…',
      chartError: 'Could not load daily bars',
      chartEmpty: 'No daily bars available',
      chartUnsupported: 'Daily bars are not available for this security',
      chartBars: 'trading days',
      chartClose: 'Close',
      rangeLabel: 'Chart range',
      range1m: '1M',
      range3m: '3M',
      range6m: '6M',
      rangeYtd: 'YTD',
      range1y: '1Y',
      range2y: '2Y',
      range3y: '3Y',
      range5y: '5Y',
      range10y: '10Y',
      peTitle: 'Price / TTM EPS',
      peNonRecurringTitle: 'Market cap / TTM non-recurring net profit',
      pbTitle: 'Price / latest book value per share',
      pePercentileTitle: 'Current PE percentile over the stored 15-year daily PE series',
      pePercentileDetail: 'Current PE percentile over {count} trading days since {since}',
      roeTitle: 'Latest reported weighted ROE',
      marketCapTitle: 'Current price times reported shares',
      ytdTitle: 'Change from the previous year close',
      quoteError: 'Quotes are unavailable right now',
      quoteErrorHint: 'The last values stay visible and the page retries automatically.',
      retry: 'Retry',
      loading: 'Loading quotes…',
      tabsLabel: 'Watchlist category',
      historySyncing: 'Syncing daily bars…',
      localNote: 'Membership and daily bars live in server SQLite. Quotes come from the configured public endpoint; verify before making investment decisions.',
    }

    function isItem(value) {
      return value !== null && typeof value === 'object'
        && typeof value.secid === 'string' && typeof value.code === 'string'
        && typeof value.name === 'string' && KINDS.includes(value.kind)
    }

    /** One shared list for the panel and the sidebar count. */
    let sharedStore
    function getStore() {
      if (sharedStore === undefined) sharedStore = createStore()
      return sharedStore
    }

    /** Server-backed membership; no watchlist data touches browser storage. */
    function createStore() {
      let state = { items: [], loading: false, loaded: false, error: '', sync: null }
      const listeners = new Set()
      let inflight
      const replace = (next) => {
        state = next
        for (const listener of listeners) listener()
      }
      const request = async (path, init) => {
        const response = await fetch(`${ROUTE}${path}`, {
          ...init,
          headers: { accept: 'application/json', ...((init && init.headers) || {}) },
        })
        const body = await response.json().catch(() => undefined)
        if (!response.ok) {
          const error = new Error((body && body.error && body.error.message) || `HTTP ${response.status}`)
          error.status = response.status
          throw error
        }
        return body
      }
      return {
        get: () => state,
        subscribe(listener) {
          listeners.add(listener)
          return () => {
            listeners.delete(listener)
          }
        },
        load() {
          if (inflight !== undefined) return inflight
          replace({ ...state, loading: true })
          inflight = request('/items').then((body) => {
            replace({
              items: Array.isArray(body.items) ? body.items.filter(isItem) : [],
              loading: false,
              loaded: true,
              error: '',
              sync: body.sync && typeof body.sync === 'object' ? body.sync : null,
            })
          }).catch((failure) => {
            replace({ ...state, loading: false, loaded: true, error: String(failure.message || failure) })
          }).finally(() => {
            inflight = undefined
          })
          return inflight
        },
        async add(item) {
          const body = await request('/items', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(item),
          })
          if (body.item) {
            replace({ ...state, items: [...state.items.filter(existing => existing.secid !== body.item.secid), body.item] })
          }
          return body.item
        },
        async remove(secid) {
          await request(`/items?secid=${encodeURIComponent(secid)}`, { method: 'DELETE' })
          replace({ ...state, items: state.items.filter(existing => existing.secid !== secid) })
        },
      }
    }

    function useItems(store) {
      const [state, setState] = React.useState(store.get())
      React.useEffect(() => {
        const unsubscribe = store.subscribe(() => setState(store.get()))
        store.load()
        return unsubscribe
      }, [store])
      return state
    }

    function useQuotes(items, reload) {
      const [quotes, setQuotes] = React.useState({})
      const [status, setStatus] = React.useState('idle')
      const [error, setError] = React.useState('')
      const [updatedAt, setUpdatedAt] = React.useState('')
      const secids = items.map(item => item.secid).join(',')

      React.useEffect(() => {
        if (secids === '') {
          setQuotes({})
          setStatus('idle')
          setError('')
          setUpdatedAt('')
          return undefined
        }
        let cancelled = false
        const controller = new AbortController()
        const load = () => {
          setStatus(current => current === 'ready' ? 'ready' : 'loading')
          fetch(`${ROUTE}/quotes?secids=${encodeURIComponent(secids)}`, {
            signal: controller.signal,
            headers: { accept: 'application/json' },
          }).then(async (response) => {
            const body = await response.json().catch(() => undefined)
            if (!response.ok) throw new Error((body && body.error && body.error.message) || `HTTP ${response.status}`)
            if (cancelled) return
            const next = {}
            for (const row of (body && body.items) || []) next[row.secid] = row
            setQuotes(next)
            setUpdatedAt(typeof body.updatedAt === 'string' ? body.updatedAt : '')
            setStatus('ready')
            setError('')
          }).catch((failure) => {
            if (cancelled || failure.name === 'AbortError') return
            setStatus('error')
            setError(String(failure.message || failure))
          })
        }
        load()
        const timer = globalThis.setInterval(() => {
          if (!globalThis.document || !globalThis.document.hidden) load()
        }, REFRESH_MS)
        const onVisibility = () => {
          if (!globalThis.document || !globalThis.document.hidden) load()
        }
        if (globalThis.document) globalThis.document.addEventListener('visibilitychange', onVisibility)
        return () => {
          cancelled = true
          controller.abort()
          globalThis.clearInterval(timer)
          if (globalThis.document) globalThis.document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [secids, reload])

      return { quotes, status, error, updatedAt }
    }

    function useSearch(query) {
      const [results, setResults] = React.useState([])
      const [loading, setLoading] = React.useState(false)
      const [error, setError] = React.useState('')

      React.useEffect(() => {
        const trimmed = query.trim()
        if (trimmed === '') {
          setResults([])
          setLoading(false)
          setError('')
          return undefined
        }
        let cancelled = false
        const controller = new AbortController()
        setLoading(true)
        const timer = globalThis.setTimeout(() => {
          fetch(`${ROUTE}/search?q=${encodeURIComponent(trimmed)}&limit=8`, {
            signal: controller.signal,
            headers: { accept: 'application/json' },
          }).then(async (response) => {
            const body = await response.json().catch(() => undefined)
            if (!response.ok) throw new Error((body && body.error && body.error.message) || `HTTP ${response.status}`)
            if (cancelled) return
            setResults(Array.isArray(body && body.items) ? body.items : [])
            setError('')
          }).catch((failure) => {
            if (cancelled || failure.name === 'AbortError') return
            setResults([])
            setError(String(failure.message || failure))
          }).finally(() => {
            if (!cancelled) setLoading(false)
          })
        }, 220)
        return () => {
          cancelled = true
          controller.abort()
          globalThis.clearTimeout(timer)
        }
      }, [query])

      return { results, loading, error }
    }

    function useMetrics(items) {
      const [state, setState] = React.useState({ metrics: {}, status: 'idle', error: '', updatedAt: '' })
      const key = items.map(item => `${item.secid}:${item.bars}:${item.lastDate || ''}`).join(',')
      React.useEffect(() => {
        if (key === '') {
          setState({ metrics: {}, status: 'idle', error: '', updatedAt: '' })
          return undefined
        }
        let cancelled = false
        const controller = new AbortController()
        const secids = items.map(item => item.secid).join(',')
        const load = () => {
          setState(current => ({ ...current, status: current.status === 'ready' ? 'ready' : 'loading' }))
          fetch(`${ROUTE}/metrics?secids=${encodeURIComponent(secids)}`, {
            signal: controller.signal,
            headers: { accept: 'application/json' },
          }).then(async (response) => {
            const body = await response.json().catch(() => undefined)
            if (!response.ok) throw new Error((body && body.error && body.error.message) || `HTTP ${response.status}`)
            if (cancelled) return
            const next = {}
            for (const row of (body && body.items) || []) next[row.secid] = row
            setState({
              metrics: next,
              status: 'ready',
              error: '',
              updatedAt: typeof body.updatedAt === 'string' ? body.updatedAt : '',
            })
          }).catch((failure) => {
            if (cancelled || failure.name === 'AbortError') return
            setState(current => ({ ...current, status: 'error', error: String(failure.message || failure) }))
          })
        }
        load()
        const timer = globalThis.setInterval(() => {
          if (!globalThis.document || !globalThis.document.hidden) load()
        }, METRICS_REFRESH_MS)
        const onVisibility = () => {
          if (!globalThis.document || !globalThis.document.hidden) load()
        }
        if (globalThis.document) globalThis.document.addEventListener('visibilitychange', onVisibility)
        return () => {
          cancelled = true
          controller.abort()
          globalThis.clearInterval(timer)
          if (globalThis.document) globalThis.document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [key])
      return state
    }

    function priceDigits(kind) {
      return kind === 'fund' ? 4 : 2
    }

    function formatPrice(value, kind) {
      return value === null || value === undefined ? '—' : value.toFixed(priceDigits(kind))
    }

    function formatChange(value, kind) {
      if (value === null || value === undefined) return '—'
      return `${value > 0 ? '+' : ''}${value.toFixed(priceDigits(kind))}`
    }

    function formatPercent(value) {
      if (value === null || value === undefined) return '—'
      return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`
    }

    function formatMultiple(value) {
      return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value.toFixed(2) : '—'
    }

    function formatRoe(value) {
      return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(2)}%` : '—'
    }

    function formatPercentile(value) {
      return typeof value === 'number' && Number.isFinite(value) ? `${value.toFixed(1)}%` : '—'
    }

    function formatMarketCap(value) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '—'
      return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 2 }).format(value)
    }

    function toneClass(value) {
      return value === null || value === undefined || value === 0 ? 'flat' : value > 0 ? 'up' : 'down'
    }

    function formatTime(value) {
      if (typeof value !== 'string' || value === '') return ''
      try {
        return new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(value))
      } catch (_error) {
        return ''
      }
    }

    /** One quote cell with the market's red-up/green-down convention. */
    function ChangeCell({ value, text, className }) {
      return h('td', { className: `dsh-watchlist-num dsh-watchlist-${toneClass(value)}${className ? ` ${className}` : ''}` }, text)
    }

    const SUGGESTED = [
      { secid: '1.600519', code: '600519', name: '贵州茅台', kind: 'stock', market: '沪A' },
      { secid: '1.000001', code: '000001', name: '上证指数', kind: 'index', market: '指数' },
      { secid: '1.510300', code: '510300', name: '沪深300ETF华泰柏瑞', kind: 'fund', market: '基金' },
    ]


    const CHART_RANGES = [
      { value: '1m', labelKey: 'range1m' },
      { value: '3m', labelKey: 'range3m' },
      { value: '6m', labelKey: 'range6m' },
      { value: 'ytd', labelKey: 'rangeYtd' },
      { value: '1y', labelKey: 'range1y' },
      { value: '2y', labelKey: 'range2y' },
      { value: '3y', labelKey: 'range3y' },
      { value: '5y', labelKey: 'range5y' },
      { value: '10y', labelKey: 'range10y' },
    ]
    const CHART_MAX_CANDLES = 700

    function chartStartDate(endDate, range) {
      if (range === 'ytd') return `${endDate.slice(0, 4)}-01-01`
      const months = {
        '1m': 1, '3m': 3, '6m': 6, '1y': 12, '2y': 24, '3y': 36, '5y': 60, '10y': 120,
      }[range] || 12
      const date = new Date(`${endDate}T00:00:00Z`)
      date.setUTCMonth(date.getUTCMonth() - months)
      return date.toISOString().slice(0, 10)
    }

    function downsampleBars(bars, limit) {
      if (bars.length <= limit) return bars
      const bucketSize = Math.ceil(bars.length / limit)
      const sampled = []
      for (let index = 0; index < bars.length; index += bucketSize) {
        const slice = bars.slice(index, index + bucketSize)
        const first = slice[0]
        const last = slice[slice.length - 1]
        if (first === undefined || last === undefined) continue
        sampled.push({
          date: last.date,
          open: first.open,
          close: last.close,
          high: Math.max(...slice.map(bar => bar.high)),
          low: Math.min(...slice.map(bar => bar.low)),
          volume: slice.reduce((sum, bar) => sum + bar.volume, 0),
        })
      }
      return sampled
    }

    function CandlestickChart({ bars, digits, label }) {
      const sampled = downsampleBars(bars, CHART_MAX_CANDLES)
      if (sampled.length === 0) return null
      const viewWidth = 1000
      const viewHeight = 440
      const left = 18
      const right = 78
      const top = 18
      const bottom = 38
      const plotWidth = viewWidth - left - right
      const plotHeight = viewHeight - top - bottom
      const rawLow = Math.min(...sampled.map(bar => bar.low))
      const rawHigh = Math.max(...sampled.map(bar => bar.high))
      const spread = rawHigh - rawLow
      const pad = spread > 0 ? spread * 0.04 : Math.max(Math.abs(rawHigh) * 0.01, 1)
      const low = rawLow - pad
      const high = rawHigh + pad
      const span = high - low || 1
      const yOf = value => top + (high - value) / span * plotHeight
      const xStep = plotWidth / sampled.length
      const bodyWidth = Math.max(1, Math.min(9, xStep * 0.62))
      const grid = Array.from({ length: 5 }, (_, index) => {
        const ratio = index / 4
        return { y: top + plotHeight * ratio, value: high - span * ratio }
      })
      const tickIndexes = [...new Set([
        0,
        Math.floor((sampled.length - 1) / 4),
        Math.floor((sampled.length - 1) / 2),
        Math.floor((sampled.length - 1) * 3 / 4),
        sampled.length - 1,
      ])]
      return h('svg', {
        className: 'dsh-watchlist-chart',
        viewBox: `0 0 ${viewWidth} ${viewHeight}`,
        role: 'img',
        'aria-label': label,
      },
        grid.map(level => h('g', { key: `grid-${level.y}` },
          h('line', {
            x1: left, x2: left + plotWidth, y1: level.y, y2: level.y,
            stroke: 'var(--dsw-alias-border-l2)', strokeWidth: 0.5,
          }),
          h('text', {
            x: left + plotWidth + 8, y: level.y + 4,
            fill: 'var(--dsw-alias-label-tertiary)', fontSize: 11,
          }, level.value.toFixed(digits)))),
        sampled.map((bar, index) => {
          const x = left + (index + 0.5) * xStep
          const tone = bar.close > bar.open ? 'up' : bar.close < bar.open ? 'down' : 'flat'
          return h('g', { key: bar.date, className: `dsh-watchlist-candle-${tone}` },
            h('line', {
              x1: x, x2: x, y1: yOf(bar.high), y2: yOf(bar.low), strokeWidth: 1,
            }),
            h('rect', {
              x: x - bodyWidth / 2,
              y: Math.min(yOf(bar.open), yOf(bar.close)),
              width: bodyWidth,
              height: Math.max(1, Math.abs(yOf(bar.open) - yOf(bar.close))),
            }),
            h('title', null, `${bar.date} O:${bar.open} H:${bar.high} L:${bar.low} C:${bar.close}`))
        }),
        tickIndexes.map(index => {
          const bar = sampled[index]
          if (bar === undefined) return null
          const x = left + (index + 0.5) * xStep
          const anchor = index === 0 ? 'start' : index === sampled.length - 1 ? 'end' : 'middle'
          return h('text', {
            key: `date-${bar.date}`,
            x: Math.max(20, Math.min(viewWidth - 20, x)),
            y: viewHeight - 12,
            textAnchor: anchor,
            fill: 'var(--dsw-alias-label-tertiary)',
            fontSize: 11,
          }, bar.date.slice(2))
        }))
    }

    function DailyChartDialog({ item, onClose, t }) {
      const [range, setRange] = React.useState('1y')
      const [reload, setReload] = React.useState(0)
      const [state, setState] = React.useState({ bars: [], loading: true, error: '' })
      React.useEffect(() => {
        setRange('1y')
      }, [item.secid])
      React.useEffect(() => {
        let cancelled = false
        const controller = new AbortController()
        setState({ bars: [], loading: true, error: '' })
        fetch(`${ROUTE}/history?secid=${encodeURIComponent(item.secid)}&days=5000`, {
          signal: controller.signal,
          headers: { accept: 'application/json' },
        }).then(async (response) => {
          const body = await response.json().catch(() => undefined)
          if (!response.ok) throw new Error((body && body.error && body.error.message) || `HTTP ${response.status}`)
          if (cancelled) return
          setState({ bars: Array.isArray(body && body.bars) ? body.bars : [], loading: false, error: '' })
        }).catch((failure) => {
          if (cancelled || failure.name === 'AbortError') return
          setState({ bars: [], loading: false, error: String(failure.message || failure) })
        })
        return () => {
          cancelled = true
          controller.abort()
        }
      }, [item.secid, reload])

      const latest = state.bars.at(-1)?.date || ''
      const start = latest === '' ? '' : chartStartDate(latest, range)
      const visible = start === '' ? [] : state.bars.filter(bar => bar.date >= start)
      const digits = item.kind === 'fund' ? 4 : 2
      const tabs = CHART_RANGES.map(option => ({
        value: option.value,
        label: t(option.labelKey),
        id: `watchlist-range-${option.value}`,
        panelId: 'watchlist-chart-panel',
      }))
      let content
      if (state.loading) {
        content = h('div', { className: 'dsh-watchlist-chart-state' }, t('chartLoading'))
      } else if (state.error !== '') {
        content = h('div', { className: 'dsh-watchlist-chart-state' },
          h('p', null, `${t('chartError')}: ${state.error}`),
          h('button', {
            type: 'button',
            className: 'dsh-watchlist-button',
            onClick: () => setReload(current => current + 1),
          }, t('retry')))
      } else if (visible.length === 0) {
        content = h('div', { className: 'dsh-watchlist-chart-state' },
          item.historySupported === false ? t('chartUnsupported') : t('chartEmpty'))
      } else {
        const last = visible[visible.length - 1]
        content = h('div', null,
          h('div', { className: 'dsh-watchlist-chart-meta' },
            h('span', null, `${visible[0].date} – ${last.date}`),
            h('span', null, `${visible.length} ${t('chartBars')}`),
            h('span', null, `${t('chartClose')} ${last.close.toFixed(digits)}`)),
          h(CandlestickChart, { bars: visible, digits, label: `${item.name} ${t('chartDescription')}` }))
      }
      return h(Modal, {
        open: true,
        onClose,
        title: `${item.name} ${item.code}`,
        description: t('chartDescription'),
        closeLabel: t('close'),
        className: 'dsh-watchlist-chart-dialog',
        contentClassName: 'dsh-watchlist-chart-content',
        footer: h('button', { type: 'button', className: 'dsh-watchlist-button', onClick: onClose }, t('close')),
      },
        h('div', { className: 'dsh-watchlist-range-scroll' },
          h(SegmentedTabs, {
            items: tabs,
            value: range,
            onChange: setRange,
            label: t('rangeLabel'),
            size: 'sm',
            className: 'dsh-watchlist-range-tabs',
          })),
        h('div', {
          id: 'watchlist-chart-panel',
          role: 'tabpanel',
          'aria-labelledby': `watchlist-range-${range}`,
        }, content))
    }

    /** The watchlist page and its search, add, refresh, and removal flows. */
    function WatchlistPage({ t }) {
      const store = getStore()
      const { items, error: listError, sync } = useItems(store)
      const [tab, setTab] = React.useState('all')
      const [query, setQuery] = React.useState('')
      const [open, setOpen] = React.useState(false)
      const [active, setActive] = React.useState(0)
      const [notice, setNotice] = React.useState('')
      const [reload, setReload] = React.useState(0)
      const [chartItem, setChartItem] = React.useState(null)
      const search = useSearch(query)
      const quoteState = useQuotes(items, reload)
      const metricState = useMetrics(items)

      React.useEffect(() => {
        if (notice === '') return undefined
        const timer = globalThis.setTimeout(() => setNotice(''), 2500)
        return () => globalThis.clearTimeout(timer)
      }, [notice])

      React.useEffect(() => {
        setActive(0)
        if (search.results.length > 0) setOpen(true)
      }, [search.results])

      const pendingBars = items.some(item => item.historySupported !== false && !item.bars)
      React.useEffect(() => {
        if (!pendingBars) return undefined
        const timer = globalThis.setInterval(() => { store.load() }, 5000)
        const stop = globalThis.setTimeout(() => { globalThis.clearInterval(timer) }, 120000)
        return () => {
          globalThis.clearInterval(timer)
          globalThis.clearTimeout(stop)
        }
      }, [store, pendingBars])

      const add = async (candidate) => {
        try {
          await store.add({
            secid: candidate.secid,
            code: candidate.code,
            name: candidate.name,
            kind: candidate.kind,
            market: candidate.market,
          })
          setNotice(`${t('added')} ${candidate.name}`)
        } catch (failure) {
          setNotice(failure && failure.status === 409
            ? t('duplicate')
            : `${t('saveError')}: ${String(failure.message || failure)}`)
        }
        setQuery('')
        setOpen(false)
      }

      const onKeyDown = (event) => {
        if (event.key === 'Escape') {
          setOpen(false)
          return
        }
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          setOpen(true)
          setActive(current => Math.min(current + 1, Math.max(search.results.length - 1, 0)))
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          setActive(current => Math.max(current - 1, 0))
          return
        }
        if (event.key === 'Enter') {
          const candidate = search.results[active] || search.results[0]
          if (candidate !== undefined) {
            event.preventDefault()
              void add(candidate)
          }
        }
      }

      const counts = {
        all: items.length,
        stock: items.filter(item => item.kind === 'stock').length,
        index: items.filter(item => item.kind === 'index').length,
        fund: items.filter(item => item.kind === 'fund').length,
      }
      const tabs = [
        { value: 'all', label: `${t('all')} ${counts.all}`, id: 'watchlist-tab-all', panelId: 'watchlist-panel' },
        { value: 'stock', label: `${t('stock')} ${counts.stock}`, id: 'watchlist-tab-stock', panelId: 'watchlist-panel' },
        { value: 'index', label: `${t('index')} ${counts.index}`, id: 'watchlist-tab-index', panelId: 'watchlist-panel' },
        { value: 'fund', label: `${t('fund')} ${counts.fund}`, id: 'watchlist-tab-fund', panelId: 'watchlist-panel' },
      ]
      const visible = tab === 'all' ? items : items.filter(item => item.kind === tab)
      const kindLabel = { stock: t('kindStock'), index: t('kindIndex'), fund: t('kindFund') }
      const updated = formatTime(quoteState.updatedAt)
      const refreshing = quoteState.status === 'loading'
      const syncing = pendingBars || (sync !== null && sync.running === true)

      return h('section', { className: 'dsh-watchlist-page', 'aria-labelledby': 'watchlist-title' },
        h('header', { className: 'dsh-watchlist-header' },
          h('div', null,
            h('h1', { id: 'watchlist-title', className: 'dsh-watchlist-title' }, t('title')),
            h('p', { className: 'dsh-watchlist-subtitle' }, t('subtitle'))),
          h('div', { className: 'dsh-watchlist-actions' },
            syncing ? h('span', { className: 'dsh-watchlist-updated' }, t('historySyncing')) : null,
            updated !== '' ? h('span', { className: 'dsh-watchlist-updated' }, `${t('updated')} ${updated}`) : null,
            h('button', {
              type: 'button',
              className: 'dsh-watchlist-button',
              disabled: refreshing || items.length === 0,
              onClick: () => setReload(current => current + 1),
            }, refreshing ? t('refreshing') : t('refresh')))),
        h('div', { className: 'dsh-watchlist-toolbar' },
          h('div', { className: 'dsh-watchlist-search-wrap' },
            h('input', {
              className: 'dsh-watchlist-search',
              type: 'search',
              role: 'combobox',
              'aria-label': t('searchPlaceholder'),
              'aria-expanded': open,
              'aria-controls': 'watchlist-suggestions',
              'aria-autocomplete': 'list',
              placeholder: t('searchPlaceholder'),
              value: query,
              onChange: (event) => { setQuery(event.target.value); setOpen(true) },
              onFocus: () => { if (search.results.length > 0) setOpen(true) },
              onBlur: () => { globalThis.setTimeout(() => setOpen(false), 120) },
              onKeyDown,
            }),
            open ? h('div', {
              id: 'watchlist-suggestions',
              className: 'dsh-watchlist-suggestions',
              role: 'listbox',
              'aria-label': t('searchHint'),
            },
              search.loading ? h('div', { className: 'dsh-watchlist-search-status' }, t('searching')) : null,
              search.error !== '' ? h('div', { className: 'dsh-watchlist-search-status' }, `${t('searchError')}: ${search.error}`) : null,
              !search.loading && search.error === '' && search.results.length === 0
                ? h('div', { className: 'dsh-watchlist-search-status' }, t('noResults')) : null,
              search.results.map((candidate, index) => h('button', {
                key: candidate.secid,
                type: 'button',
                role: 'option',
                'aria-selected': index === active,
                'data-active': index === active ? 'true' : 'false',
                className: 'dsh-watchlist-suggestion',
                onMouseDown: (event) => { event.preventDefault(); void add(candidate) },
                onMouseEnter: () => setActive(index),
              },
                h('span', { className: 'dsh-watchlist-suggestion-name' }, candidate.name),
                h('span', { className: 'dsh-watchlist-suggestion-code' }, `${candidate.code}${candidate.market ? ` · ${candidate.market}` : ''}`),
                h(Tag, { tone: 'neutral' }, kindLabel[candidate.kind])))) : null),
          h(SegmentedTabs, { items: tabs, value: tab, onChange: setTab, label: t('tabsLabel'), size: 'sm' })),
        notice !== '' ? h('div', { className: 'dsh-watchlist-notice', role: 'status' }, notice) : null,
        listError !== '' ? h('div', { className: 'dsh-watchlist-error', role: 'alert' },
          h('span', null, `${t('listError')}: ${listError}`),
          h('button', {
            type: 'button',
            className: 'dsh-watchlist-button',
            onClick: () => { store.load() },
          }, t('retry'))) : null,
        quoteState.error !== '' ? h('div', { className: 'dsh-watchlist-error', role: 'alert' },
          h('span', null, `${t('quoteError')}: ${quoteState.error}`),
          h('button', {
            type: 'button',
            className: 'dsh-watchlist-button',
            onClick: () => setReload(current => current + 1),
          }, t('retry'))) : null,
        items.length === 0
          ? h('div', { className: 'dsh-watchlist-empty' },
            h('h2', null, t('emptyTitle')),
            h('p', null, t('emptyBody')),
            h('div', { className: 'dsh-watchlist-quick' },
              SUGGESTED.map(candidate => h('button', {
                key: candidate.secid,
                type: 'button',
                onClick: () => { void add(candidate) },
              }, `${candidate.name} ${candidate.code}`))))
          : h('div', { className: 'dsh-watchlist-table-wrap', id: 'watchlist-panel', role: 'tabpanel' },
            h('table', { className: 'dsh-watchlist-table' },
              h('thead', null, h('tr', null,
                h('th', { scope: 'col' }, t('tableName')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num' }, t('tablePrice')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num' }, t('tableChangePct')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-change' }, t('tableChange')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-pe', title: t('peTitle') }, t('tablePe')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-pe-nr', title: t('peNonRecurringTitle') }, t('tablePeNonRecurring')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-pb', title: t('pbTitle') }, t('tablePb')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-percentile', title: t('pePercentileTitle') }, t('tablePePercentile')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-roe', title: t('roeTitle') }, t('tableRoe')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-mcap', title: t('marketCapTitle') }, t('tableTotalMarketCap')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-fcap', title: t('marketCapTitle') }, t('tableFloatMarketCap')),
                h('th', { scope: 'col', className: 'dsh-watchlist-num dsh-watchlist-col-ytd', title: t('ytdTitle') }, t('tableYtd')),
                h('th', { scope: 'col', className: 'dsh-watchlist-col-type' }, t('tableType')),
                h('th', { scope: 'col' }, t('tableAction')))),
              h('tbody', null, visible.map(item => {
                const quote = quoteState.quotes[item.secid]
                const metrics = metricState.metrics[item.secid]
                const metricText = (value, formatter) => metrics === undefined
                  ? (metricState.status === 'loading' ? '…' : '—')
                  : formatter(value)
                return h('tr', { key: item.secid },
                  h('td', null, h('div', { className: 'dsh-watchlist-name' },
                    h('strong', null, item.name),
                    h('span', null, `${item.code}${item.market ? ` · ${item.market}` : ''}`))),
                  h('td', { className: 'dsh-watchlist-num' }, quote === undefined ? '—' : formatPrice(quote.price, item.kind)),
                  h(ChangeCell, { value: quote === undefined ? null : quote.changePct, text: quote === undefined ? '—' : formatPercent(quote.changePct) }),
                  h(ChangeCell, {
                    value: quote === undefined ? null : quote.change,
                    text: quote === undefined ? '—' : formatChange(quote.change, item.kind),
                    className: 'dsh-watchlist-col-change',
                  }),
                  h('td', { className: 'dsh-watchlist-num dsh-watchlist-col-pe', title: t('peTitle') }, metricText(metrics && metrics.pe, formatMultiple)),
                  h('td', { className: 'dsh-watchlist-num dsh-watchlist-col-pe-nr', title: t('peNonRecurringTitle') }, metricText(metrics && metrics.peExclNonRecurring, formatMultiple)),
                  h('td', { className: 'dsh-watchlist-num dsh-watchlist-col-pb', title: t('pbTitle') }, metricText(metrics && metrics.pb, formatMultiple)),
                  h('td', { className: 'dsh-watchlist-num dsh-watchlist-col-percentile', title: metrics && metrics.pePercentileSince ? t('pePercentileDetail').replace('{since}', metrics.pePercentileSince).replace('{count}', String(metrics.pePercentileSamples)) : t('pePercentileTitle') }, metricText(metrics && metrics.pePercentile, formatPercentile)),
                  h('td', { className: 'dsh-watchlist-num dsh-watchlist-col-roe', title: metrics && metrics.roeReportDate ? `${t('roeTitle')} (${metrics.roeReportDate})` : t('roeTitle') }, metricText(metrics && metrics.roe, formatRoe)),
                  h('td', { className: 'dsh-watchlist-num dsh-watchlist-col-mcap', title: t('marketCapTitle') }, metricText(metrics && metrics.totalMarketCap, formatMarketCap)),
                  h('td', { className: 'dsh-watchlist-num dsh-watchlist-col-fcap', title: t('marketCapTitle') }, metricText(metrics && metrics.floatMarketCap, formatMarketCap)),
                  h(ChangeCell, {
                    value: metrics === undefined || metrics.ytdChange === null || metrics.ytdChange === undefined ? null : metrics.ytdChange,
                    text: metricText(metrics && metrics.ytdChange, formatPercent),
                    className: 'dsh-watchlist-col-ytd',
                  }),
                  h('td', { className: 'dsh-watchlist-col-type' }, h(Tag, { tone: 'neutral' }, kindLabel[item.kind])),
                  h('td', { className: 'dsh-watchlist-actions-cell' },
                    h('button', {
                      type: 'button',
                      className: 'dsh-watchlist-view',
                      disabled: item.historySupported === false,
                      title: item.historySupported === false ? t('chartUnsupported') : t('viewAria'),
                      'aria-label': `${t('viewAria')} ${item.name}`,
                      onClick: () => setChartItem(item),
                    }, t('view')),
                    h('button', {
                      type: 'button',
                      className: 'dsh-watchlist-remove',
                      'aria-label': `${t('removeAria')} ${item.name}`,
                      onClick: () => {
                        store.remove(item.secid).catch((failure) => {
                          setNotice(`${t('saveError')}: ${String(failure.message || failure)}`)
                        })
                      },
                    }, t('remove'))))
              })))),
        h('p', { className: 'dsh-watchlist-note' }, t('localNote')),
        chartItem === null ? null : h(DailyChartDialog, {
          item: chartItem,
          t,
          onClose: () => { setChartItem(null) },
        }))
    }

    /** Left-sidebar entry icon for the watchlist panel. */
    function WatchlistIcon({ size }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 20 20',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
        h('path', { d: 'M3 16.5h14' }),
        h('path', { d: 'M4.5 13.5 8 9l3 2.5 4.5-6' }),
        h('circle', { cx: '8', cy: '9', r: '1.2', fill: 'currentColor', stroke: 'none' }))
    }

    /** Count shown at the trailing edge of the sidebar row. */
    function WatchlistCount() {
      const { items } = useItems(getStore())
      if (items.length === 0) return null
      return h('span', { className: 'dsh-watchlist-count' }, String(items.length))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(NS)
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'watchlist: dictionaries')
        ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, WatchlistPage)), 'watchlist: main panel')
        ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 20,
          locale: NS,
          label: () => t('title'),
        }, WatchlistIcon)), 'watchlist: sidebar entry')
        ctx.effect(() => ctx.slots.inject('sidebar.panellist.trailing', () => ctx.slots.register({
          name: 'sidebar.panellist.trailing',
          id: PANEL_ID,
          locale: NS,
        }, WatchlistCount)), 'watchlist: sidebar count')
      },
    }
  },
})
