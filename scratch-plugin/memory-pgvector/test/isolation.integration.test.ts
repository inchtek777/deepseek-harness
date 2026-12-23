/**
 * Integration test for scope isolation and optional RLS. It needs two
 * connection strings: an admin URL able to create extensions/tables/roles and
 * an application URL for a role with table privileges only. Both are skipped
 * when the variables are absent.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { PgVectorMemoryStore } from '../src/store.ts'
import type { ResolvedConfig } from '../src/config.ts'
import type { MemoryScope } from '../src/identity.ts'

const adminUrl = process.env.MEMORY_TEST_ADMIN_URL ?? ''
const appUrl = process.env.MEMORY_TEST_APP_URL ?? ''
const skip = adminUrl === '' || appUrl === ''

const signal = new AbortController().signal

function config(connectionString: string, table: string, schemaAutoCreate: boolean): ResolvedConfig {
  return {
    connectionString,
    tenantId: 'tenant-a',
    userIdSource: 'fixed',
    userId: 'user-a',
    table,
    dimensions: 3,
    embedding: { baseUrl: 'http://127.0.0.1:1', model: 'test', apiKey: undefined, apiKeyEnv: 'UNUSED', timeoutMs: 1000 },
    poolMax: 2,
    statementTimeoutMs: 5000,
    schemaAutoCreate,
    hnswIndex: true,
    instructions: false,
  }
}

test('isolates tenants and users, including under RLS', { skip }, async () => {
  const table = `it_memories_${Date.now()}`
  const role = 'dsh_it_app'
  const admin = new pg.Client({ connectionString: adminUrl })
  await admin.connect()
  const adminStore = new PgVectorMemoryStore(config(adminUrl, table, true), { warn: () => undefined })

  try {
    await adminStore.init()
    // A previous failed run may have left the fixed test role with grants.
    await admin.query(`DROP OWNED BY ${role}`).catch(() => undefined)
    await admin.query(`DROP ROLE IF EXISTS ${role}`)
    await admin.query(`CREATE ROLE ${role} LOGIN PASSWORD 'it-password'`)
    await admin.query(`GRANT USAGE ON SCHEMA public TO ${role}`)
    await admin.query(`GRANT SELECT, INSERT, DELETE ON ${table} TO ${role}`)
    await admin.query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`)
    await admin.query(`ALTER TABLE ${table} FORCE ROW LEVEL SECURITY`)
    await admin.query(`CREATE POLICY ${table}_scope ON ${table}
      USING (tenant_id = current_setting('dsh.tenant_id', true) AND user_id = current_setting('dsh.user_id', true))
      WITH CHECK (tenant_id = current_setting('dsh.tenant_id', true) AND user_id = current_setting('dsh.user_id', true))`)

    const appStore = new PgVectorMemoryStore(config(appUrl, table, false), { warn: () => undefined })
    const scopeA: MemoryScope = { tenantId: 'tenant-a', userId: 'user-a' }
    const scopeB: MemoryScope = { tenantId: 'tenant-a', userId: 'user-b' }

    try {
      const alpha = await appStore.save(scopeA, {
        content: 'alpha', tags: ['a'], source: undefined, sessionId: undefined, embedding: [1, 0, 0],
      }, signal)
      await appStore.save(scopeA, {
        content: 'alpha-2', tags: [], source: undefined, sessionId: undefined, embedding: [0, 1, 0],
      }, signal)
      await appStore.save(scopeB, {
        content: 'beta', tags: [], source: undefined, sessionId: undefined, embedding: [1, 0, 0],
      }, signal)

      const hitsA = await appStore.search(scopeA, [1, 0, 0], 10, 0, signal)
      assert.deepEqual(hitsA.map((hit) => hit.content), ['alpha', 'alpha-2'])
      const hitsB = await appStore.search(scopeB, [1, 0, 0], 10, 0, signal)
      assert.deepEqual(hitsB.map((hit) => hit.content), ['beta'])

      assert.equal(await appStore.forget(scopeB, alpha, signal), false)
      assert.equal((await appStore.search(scopeA, [1, 0, 0], 10, 0, signal)).length, 2)
      assert.equal(await appStore.forget(scopeA, alpha, signal), true)
      assert.equal((await appStore.search(scopeA, [1, 0, 0], 10, 0, signal)).length, 1)

      const raw = new pg.Client({ connectionString: appUrl })
      await raw.connect()
      try {
        assert.equal((await raw.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]?.n, 0)
        await raw.query('BEGIN')
        await raw.query("SELECT set_config('dsh.tenant_id', 'tenant-a', true), set_config('dsh.user_id', 'user-a', true)")
        assert.equal((await raw.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`)).rows[0]?.n, 1)
        assert.equal((await raw.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${table} WHERE user_id = 'user-b'`)).rows[0]?.n, 0)
        await raw.query('ROLLBACK')
      } finally {
        await raw.end()
      }
    } finally {
      await appStore.close()
    }
  } finally {
    await adminStore.close()
    await admin.query(`DROP TABLE IF EXISTS ${table} CASCADE`)
    await admin.query(`DROP OWNED BY ${role}`)
    await admin.query(`DROP ROLE ${role}`)
    await admin.end()
  }
})
