/**
 * Browser-half wiring: the bundle registers one left-sidebar entry, its count,
 * and the matching main panel, and renders the localized empty state from the
 * real component tree.
 */

import assert from 'node:assert/strict'

interface ElementNode {
  readonly type: unknown
  readonly props: Record<string, unknown>
  readonly children: readonly unknown[]
}

interface SlotOptions {
  readonly name: string
  readonly id?: string
  readonly key?: string
  readonly order?: number
  readonly locale?: string
  readonly label?: () => string
}

type SlotComponent = (props: Record<string, unknown>) => unknown

interface ClientModule {
  readonly inject: string[]
  apply(ctx: FakeContext): void
}

interface BundleRegistration {
  readonly id: string
  meta(): { stylesheets: Record<string, { text: () => string }> }
  factory(require: (specifier: string) => unknown): ClientModule
}

interface FakeContext {
  effect(factory: () => void | (() => void), name: string): void
  locale: {
    bind(ns: string): (key: string) => string
    register(ns: string, dictionaries: Record<string, Record<string, string>>): () => void
  }
  slots: {
    inject(name: string, factory: () => () => void): () => void
    register(options: SlotOptions, component: SlotComponent): () => void
  }
}

const captured: { registration?: BundleRegistration } = {}
const storage = new Map<string, string>()
const globalRecord = globalThis as Record<string, unknown>
globalRecord.window = {
  __ModuleLoader__: { load: (entry: BundleRegistration) => { captured.registration = entry } },
  localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => { storage.set(key, value) },
  },
  addEventListener: () => {},
}
globalRecord.localStorage = (globalRecord.window as Record<string, unknown>).localStorage
globalRecord.__DSH_WATCHLIST__ = { routeBase: '/plugins/watchlist', refreshMs: 15000 }

await import(new URL('../client.js', import.meta.url).href)

const registration = captured.registration
assert.ok(registration !== undefined, 'the client bundle registered itself')
assert.equal(registration.id, 'dsh-watchlist')
assert.match(registration.meta().stylesheets['dsh-watchlist.css']?.text() ?? '', /dsh-watchlist-page/)

function createElement(type: unknown, props: Record<string, unknown> | null, ...children: unknown[]): ElementNode {
  return { type, props: props ?? {}, children }
}

function Tag(props: Record<string, unknown>): ElementNode {
  return { type: Tag, props, children: [] }
}

function SegmentedTabs(props: Record<string, unknown>): ElementNode {
  return { type: SegmentedTabs, props, children: [] }
}

function Modal(props: Record<string, unknown>): ElementNode {
  return { type: Modal, props, children: [] }
}

const React = {
  createElement,
  useState(initial: unknown) {
    return [typeof initial === 'function' ? (initial as () => unknown)() : initial, () => {}]
  },
  useEffect() {},
  useMemo(factory: () => unknown) { return factory() },
}

const dictionaries: Record<string, Record<string, string>> = {}
const registered: { options: SlotOptions; component: SlotComponent }[] = []

const module = registration.factory((specifier) => {
  if (specifier === 'react') return React
  if (specifier === '@deepseek-ai/dsh-client-ui-primitives') return { Modal, Tag, SegmentedTabs }
  throw new Error(`unexpected module ${specifier}`)
})

assert.deepEqual(module.inject, ['slots', 'locale'])

const ctx: FakeContext = {
  effect(factory) {
    const dispose = factory()
    assert.equal(typeof dispose, 'function')
  },
  locale: {
    bind: () => key => dictionaries.zh?.[key] ?? key,
    register: (_ns, entries) => {
      Object.assign(dictionaries, entries)
      return () => {}
    },
  },
  slots: {
    inject: (_name, factory) => factory(),
    register: (options, component) => {
      registered.push({ options, component })
      return () => {}
    },
  },
}
module.apply(ctx)

const main = registered.find(entry => entry.options.name === 'main')
assert.equal(main?.options.key, 'watchlist')
const sidebar = registered.find(entry => entry.options.name === 'sidebar.panellist')
assert.equal(sidebar?.options.id, 'watchlist')
assert.equal(sidebar?.options.order, 20)
assert.equal(sidebar?.options.label?.(), '自选股')
const count = registered.find(entry => entry.options.name === 'sidebar.panellist.trailing')
assert.equal(count?.options.id, 'watchlist')
assert.equal(dictionaries.zh?.title, '自选股')
assert.equal(dictionaries.en?.title, 'Watchlist')

function flatten(node: unknown, out: string[] = []): string[] {
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node))
    return out
  }
  if (Array.isArray(node)) {
    for (const child of node) flatten(child, out)
    return out
  }
  if (node !== null && typeof node === 'object') {
    const element = node as ElementNode
    for (const child of element.children) flatten(child, out)
  }
  return out
}

const tree = main?.component({ t: (key: string) => dictionaries.zh?.[key] ?? key })
const text = flatten(tree).join(' ')
assert.match(text, /自选股/)
assert.match(text, /还没有自选/)
assert.match(text, /贵州茅台 600519/)
console.log('client tests passed')
