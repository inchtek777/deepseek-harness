import test from 'node:test'
import assert from 'node:assert/strict'
import { HarnessError } from '@deepseek-ai/dsh-llm'
import { Config as ConfigSchema, liveSettings, resolveConfig } from '../src/config.ts'
import type { Config } from '../src/config.ts'

/** Raw values before schemastery materializes defaults and volatile references. */
const base = {
  connectionString: 'postgres://localhost/dsh',
  tenantId: 'acme',
  dimensions: 1024,
  embedding: { baseUrl: 'http://127.0.0.1:11434/v1', model: 'bge-m3' },
}

/** Parse raw values the way the Host Loader does. */
function parse(overrides: Record<string, unknown> = {}): Config {
  return ConfigSchema({ ...base, ...overrides })
}

test('fills documented defaults', () => {
  const parsed = parse()
  const resolved = resolveConfig(parsed)
  assert.equal(resolved.userIdSource, 'anonymous')
  assert.equal(resolved.table, 'dsh_memories')
  assert.equal(resolved.poolMax, 5)
  assert.equal(parsed.autoRecallEnabled.get(), true)
  assert.equal(parsed.autoRecallLimit.get(), 3)
  assert.equal(parsed.autoRecallMinScore.get(), 0.55)
  assert.equal(parsed.autoRecallMaxChars.get(), 2000)
  assert.equal(parsed.toolLimit.get(), 5)
  assert.equal(parsed.toolMinScore.get(), 0.3)
})

test('reads live limits through their references', () => {
  const parsed = parse()
  const live = liveSettings(parsed)
  assert.deepEqual(
    [live.autoRecallEnabled(), live.autoRecallLimit(), live.autoRecallMinScore(), live.autoRecallMaxChars(), live.toolLimit(), live.toolMinScore()],
    [true, 3, 0.55, 2000, 5, 0.3],
  )
})

test('rejects an empty tenant', () => {
  assert.throws(
    () => resolveConfig(parse({ tenantId: '   ' })),
    (error: unknown) => error instanceof HarnessError && error.code === 'MEMORY_INVALID_CONFIG',
  )
})

test('requires a user id for the fixed identity source', () => {
  assert.throws(
    () => resolveConfig(parse({ userIdSource: 'fixed' })),
    (error: unknown) => error instanceof HarnessError && error.code === 'MEMORY_INVALID_CONFIG',
  )
})

test('rejects a table name that cannot be safely quoted into DDL', () => {
  assert.throws(
    () => resolveConfig(parse({ table: 'memories; DROP TABLE users' })),
    (error: unknown) => error instanceof HarnessError && error.code === 'MEMORY_INVALID_CONFIG',
  )
})

test('keeps a fixed user id inside the scope', () => {
  const resolved = resolveConfig(parse({ userIdSource: 'fixed', userId: ' user-1 ' }))
  assert.equal(resolved.userId, 'user-1')
})
