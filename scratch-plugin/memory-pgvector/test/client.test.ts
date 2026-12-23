/**
 * Browser-half contract: the bundle registers the personal-memory settings
 * page and row configuration over the Host's `memory-pgvector` form, keeps
 * every field bounded like the Host schema, and renders localized copy. The
 * primitives are stubs because the real ones arrive from the page's baseline
 * module table; this test owns only the plugin's wiring.
 */

import assert from 'node:assert/strict'

/** One created element from the stubbed React entry. */
interface ElementNode {
  readonly type: unknown
  readonly props: Record<string, unknown>
  readonly children: readonly unknown[]
}

/** Field conversion the card hands to the shared form model. */
interface SettingsFieldSpec {
  readonly field: string
  readonly format: (value: unknown) => string
  readonly parse: (text: string) => { kind: 'set'; value: unknown } | { kind: 'clear' } | undefined
}

/** Options the card registers a slot with. */
interface SlotOptions {
  readonly name: string
  readonly id?: string
  readonly key?: string
  readonly order?: number
  readonly locale?: string
  readonly label?: () => string
  readonly inject?: () => Record<string, unknown>
}

/** Component shape the slot renderer calls. */
type SlotComponent = (props: Record<string, unknown>) => unknown

/** Browser half the bundle factory returns. */
interface ClientModule {
  readonly inject: string[]
  apply(ctx: FakeContext): void
}

/** Bundle registration captured from the module loader. */
interface BundleRegistration {
  readonly id: string
  meta(): { stylesheets: Record<string, { text: () => string }> }
  factory(require: (specifier: string) => unknown): ClientModule
}

/** Services and hooks the card touches. */
interface FakeContext {
  effect(factory: () => void | (() => void), name: string): void
  locale: {
    bind(ns: string): (key: string) => string
    register(ns: string, dictionaries: Record<string, Record<string, string>>): () => void
  }
  configForms: {
    get(id: string): unknown
    whileServed(ids: readonly string[], register: (served: ReadonlySet<string>) => () => void): () => void
  }
  slots: {
    inject(name: string, factory: () => () => void): () => void
    register(options: SlotOptions, component: SlotComponent): () => void
  }
}

const captured: { registration?: BundleRegistration } = {}
Reflect.set(globalThis, 'window', {
  __ModuleLoader__: { load: (entry: BundleRegistration) => { captured.registration = entry } },
})
await import(new URL('../client.js', import.meta.url).href)

const registration = captured.registration
assert.ok(registration !== undefined, 'the client bundle registered itself')

/** Render a stub element, flattening children into {@link ElementNode}. */
function createElement(type: unknown, props: Record<string, unknown> | null, ...children: unknown[]): ElementNode {
  return { type, props: props ?? {}, children }
}

/** The shared form frame; identity marks it in the rendered tree. */
function SettingsForm(props: Record<string, unknown>): ElementNode {
  return { type: SettingsForm, props, children: [] }
}

/** One bounded text field; identity marks it in the rendered tree. */
function SettingsValueField(props: Record<string, unknown>): ElementNode {
  return { type: SettingsValueField, props, children: [] }
}

/** The automatic-recall switch; identity marks it in the rendered tree. */
function Switch(props: Record<string, unknown>): ElementNode {
  return { type: Switch, props, children: [] }
}

/** Badge used by the override indicator. */
function Tag(props: Record<string, unknown>): ElementNode {
  return { type: Tag, props, children: [] }
}

/** The real model's field readers, stubbed with one accepted value. */
class FakeSettingsFormModel {
  static last: FakeSettingsFormModel | undefined
  readonly specs: ReadonlyMap<string, SettingsFieldSpec>
  constructor(_scope: unknown, specs: readonly SettingsFieldSpec[]) {
    this.specs = new Map(specs.map(spec => [spec.field, spec]))
    FakeSettingsFormModel.last = this
  }
  bind(): { getSnapshot(): unknown; subscribe(): () => void } {
    return { getSnapshot: () => undefined, subscribe: () => () => {} }
  }
  shell(): Record<string, unknown> {
    return { available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false }
  }
  field(name: string): Record<string, unknown> {
    return { text: name === 'autoRecallEnabled' ? 'true' : '3', overridden: false, invalid: false }
  }
  actions(): Record<string, unknown> {
    return { edit: () => {}, resetField: () => {}, save: () => {}, discard: () => {} }
  }
  dispose(): void {}
}

const module = registration.factory((specifier) => {
  if (specifier === 'react') return { createElement }
  if (specifier === '@deepseek-ai/dsh-client-ui-primitives') {
    return {
      SettingsForm,
      SettingsFormModel: FakeSettingsFormModel,
      SettingsValueField,
      Switch,
      Tag,
      settingsNumberField: (field: string): SettingsFieldSpec => ({
        field,
        format: value => typeof value === 'number' ? String(value) : '',
        parse: (text) => {
          const trimmed = text.trim()
          if (trimmed === '') return { kind: 'clear' }
          const parsed = Number(trimmed)
          return Number.isFinite(parsed) ? { kind: 'set', value: parsed } : undefined
        },
      }),
    }
  }
  throw new Error(`the bundle requested an unexpected module: ${specifier}`)
})

assert.deepEqual(module.inject, ['slots', 'locale', 'configForms'])

const dictionaries: [string, Record<string, Record<string, string>>][] = []
const registrations: [SlotOptions, SlotComponent][] = []
const served: string[][] = []
let formReads = 0
const ctx: FakeContext = {
  effect: (factory, name) => {
    const disposer = factory()
    assert.ok(disposer === undefined || typeof disposer === 'function', `effect ${name} returned a disposer`)
  },
  locale: {
    bind: ns => key => `${ns}:${key}`,
    register: (ns, entries) => { dictionaries.push([ns, entries]); return () => {} },
  },
  configForms: {
    get: (id) => {
      formReads++
      assert.equal(id, 'memory-pgvector')
      return {}
    },
    whileServed: (ids, register) => { served.push([...ids]); return register(new Set(ids)) },
  },
  slots: {
    inject: (_name, factory) => factory(),
    register: (options, component) => { registrations.push([options, component]); return () => {} },
  },
}

module.apply(ctx)

assert.deepEqual(dictionaries.map(([ns]) => ns), ['settings.memoryPgvector'])
assert.equal(dictionaries[0]?.[1].en?.title, 'Personal memory')
assert.equal(dictionaries[0]?.[1].zh?.title, '个人记忆')
assert.equal(formReads, 1)
assert.deepEqual(served, [['memory-pgvector'], ['memory-pgvector']])
assert.deepEqual(registrations.map(([options]) => options.name), ['settings.section', 'plugins.row.config'])
assert.equal(registrations[0]?.[0].id, 'memory-pgvector')
assert.equal(registrations[0]?.[0].order, 50)
assert.equal(registrations[1]?.[0].key, 'dsh-memory-pgvector#memory-pgvector')

const specs = FakeSettingsFormModel.last?.specs
assert.ok(specs !== undefined, 'the card constructed its form model')
assert.deepEqual(specs.get('autoRecallLimit')?.parse('0'), undefined)
assert.deepEqual(specs.get('autoRecallLimit')?.parse('2.5'), undefined)
assert.deepEqual(specs.get('autoRecallLimit')?.parse('20'), { kind: 'set', value: 20 })
assert.deepEqual(specs.get('autoRecallMinScore')?.parse('0.6'), { kind: 'set', value: 0.6 })
assert.equal(specs.get('autoRecallMinScore')?.parse('1.1'), undefined)
assert.equal(specs.get('autoRecallMaxChars')?.parse('199'), undefined)
assert.deepEqual(specs.get('autoRecallEnabled')?.parse('false'), { kind: 'set', value: false })
assert.equal(specs.get('autoRecallEnabled')?.parse('yes'), undefined)

const card = registrations[0]?.[1]
assert.ok(card !== undefined, 'the settings section component registered')

/** One projected control state the stubbed hook returns. */
const field = { text: '3', overridden: false, invalid: false }
const projected = {
  available: true, writable: true, dirty: false, invalid: false, saving: false, failed: false,
  autoRecallEnabled: { text: 'true', overridden: false, invalid: false },
  autoRecallLimit: field,
  autoRecallMinScore: field,
  autoRecallMaxChars: field,
  toolLimit: field,
  toolMinScore: field,
}
const t = ctx.locale.bind('settings.memoryPgvector')
const props = {
  t,
  useMemoryCard: (select: (value: unknown) => unknown) => select(projected),
  edit: () => {}, resetField: () => {}, save: () => {}, discard: () => {},
}

assert.equal(card({ ...props, view: 'summary' }), 'settings.memoryPgvector:summary')

/** Collect every element in a rendered tree. */
function isElementNode(value: unknown): value is ElementNode {
  return typeof value === 'object' && value !== null && 'type' in value && 'props' in value && 'children' in value
}

function collect(node: unknown, out: ElementNode[] = []): ElementNode[] {
  if (!isElementNode(node)) return out
  out.push(node)
  for (const child of node.children) collect(child, out)
  return out
}

const tree = card(props)
const elements = collect(tree)
assert.equal(elements.filter(node => node.type === SettingsForm).length, 1)
assert.equal(elements.filter(node => node.type === Switch).length, 1)
assert.equal(elements.filter(node => node.type === SettingsValueField).length, 5)
