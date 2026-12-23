/**
 * PostgreSQL + pgvector storage. Every statement runs inside a transaction
 * that first sets the `dsh.tenant_id` and `dsh.user_id` transaction-local
 * settings, and every predicate repeats both columns. With the optional RLS
 * policies from `schema.sql`, a query that forgets either column still cannot
 * read another tenant or user.
 *
 * @module dsh-memory-pgvector/store
 */

import { randomUUID } from 'node:crypto'
import pg from 'pg'
import type { PoolClient, QueryResult, QueryResultRow } from 'pg'
import { HarnessError } from '@deepseek-ai/dsh-llm'
import type { ResolvedConfig } from './config.ts'
import type { MemoryScope } from './identity.ts'

const { Pool } = pg

/** Minimal logger contract so the store does not depend on a Context. */
export interface StoreLogger {
  warn(message: string): void
}

/** One saved memory returned by a search. */
export interface MemoryHit {
  readonly id: string
  readonly content: string
  readonly tags: readonly string[]
  readonly source: string | null
  readonly sessionId: string | null
  readonly createdAt: string
  readonly score: number
}

/** One memory to persist. */
export interface SaveMemory {
  readonly content: string
  readonly tags: readonly string[]
  readonly source: string | undefined
  readonly sessionId: string | undefined
  readonly embedding: readonly number[]
}

/** Owns the pool, schema checks, and all scoped statements. */
export class PgVectorMemoryStore {
  private readonly pool: pg.Pool
  private readonly table: string

  /**
   * @param config - resolved plugin config.
   * @param logger - receives pool-level warnings.
   */
  constructor(
    private readonly config: ResolvedConfig,
    private readonly logger: StoreLogger,
  ) {
    this.table = config.table
    this.pool = new Pool({
      connectionString: config.connectionString,
      max: config.poolMax,
      application_name: 'dsh-memory-pgvector',
      statement_timeout: config.statementTimeoutMs,
      connectionTimeoutMillis: 10000,
    })
    this.pool.on('error', (error) => {
      this.logger.warn(`memory-pgvector: idle PostgreSQL client failed: ${error.message}`)
    })
  }

  /**
   * Create the extension, table, and indexes when configured, then verify the
   * embedding column matches the configured dimensions.
   * @throws a `HarnessError` with `MEMORY_SCHEMA_INIT_FAILED`, `MEMORY_SCHEMA_MISSING`, or `MEMORY_SCHEMA_DIMENSION_MISMATCH`.
   */
  async init(): Promise<void> {
    if (this.config.schemaAutoCreate) {
      try {
        await this.pool.query('CREATE EXTENSION IF NOT EXISTS vector')
        await this.pool.query(this.createTableSql())
        await this.pool.query(
          `CREATE INDEX IF NOT EXISTS "${this.table}_scope_created_idx" ON "${this.table}" (tenant_id, user_id, created_at DESC)`,
        )
        if (this.config.hnswIndex && this.config.dimensions <= 2000) {
          await this.pool.query(
            `CREATE INDEX IF NOT EXISTS "${this.table}_embedding_idx" ON "${this.table}" USING hnsw (embedding vector_cosine_ops)`,
          )
        } else if (this.config.hnswIndex) {
          this.logger.warn(
            `memory-pgvector: skipping HNSW index because pgvector indexes support at most 2000 dimensions (configured ${this.config.dimensions})`,
          )
        }
      } catch (error) {
        throw new HarnessError(
          'memory-pgvector: schema initialization failed; run schema.sql with a role allowed to create extensions and tables',
          'MEMORY_SCHEMA_INIT_FAILED',
          { cause: error },
        )
      }
    }
    await this.assertSchema()
  }

  /** Close the pool and wait for its clients. */
  async close(): Promise<void> {
    await this.pool.end()
  }

  /**
   * Insert one memory for the scope.
   * @returns the new row id.
   */
  async save(scope: MemoryScope, memory: SaveMemory, signal: AbortSignal): Promise<string> {
    const id = randomUUID()
    await this.withScope(scope, async (client) => {
      await this.query(client, `
        INSERT INTO "${this.table}"
          (id, tenant_id, user_id, content, embedding, tags, source, session_id)
        VALUES ($1::uuid, $2, $3, $4, $5::vector, $6, $7, $8)
      `, [
        id,
        scope.tenantId,
        scope.userId,
        memory.content,
        vectorLiteral(memory.embedding),
        [...memory.tags],
        memory.source ?? null,
        memory.sessionId ?? null,
      ], signal)
    }, signal)
    return id
  }

  /**
   * Cosine-similarity search restricted to the scope.
   * @returns up to `limit` rows with `score >= minScore`, nearest first.
   */
  async search(scope: MemoryScope, embedding: readonly number[], limit: number, minScore: number, signal: AbortSignal): Promise<MemoryHit[]> {
    const vector = vectorLiteral(embedding)
    return this.withScope(scope, async (client) => {
      const result = await this.query<MemoryRow>(client, `
        SELECT id::text AS id,
               content,
               tags,
               source,
               session_id,
               created_at,
               1 - (embedding <=> $3::vector) AS score
          FROM "${this.table}"
         WHERE tenant_id = $1
           AND user_id = $2
           AND 1 - (embedding <=> $3::vector) >= $5
         ORDER BY embedding <=> $3::vector
         LIMIT $4
      `, [scope.tenantId, scope.userId, vector, limit, minScore], signal)
      return result.rows.map(toHit)
    }, signal)
  }

  /**
   * Delete one memory only when it belongs to the scope.
   * @returns whether a row was deleted.
   */
  async forget(scope: MemoryScope, id: string, signal: AbortSignal): Promise<boolean> {
    return this.withScope(scope, async (client) => {
      const result = await client.query(
        `DELETE FROM "${this.table}" WHERE id = $3::uuid AND tenant_id = $1 AND user_id = $2`,
        [scope.tenantId, scope.userId, id],
      )
      return (result.rowCount ?? 0) > 0
    }, signal)
  }

  /** Create the table in the shape this plugin expects. */
  private createTableSql(): string {
    return `
      CREATE TABLE IF NOT EXISTS "${this.table}" (
        id uuid PRIMARY KEY,
        tenant_id text NOT NULL,
        user_id text NOT NULL,
        content text NOT NULL,
        embedding vector(${this.config.dimensions}) NOT NULL,
        tags text[] NOT NULL DEFAULT '{}',
        source text,
        session_id text,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "${this.table}_scope_nonempty" CHECK (length(tenant_id) > 0 AND length(user_id) > 0),
        CONSTRAINT "${this.table}_content_nonempty" CHECK (length(content) > 0)
      )
    `
  }

  /** Verify the table exists and its embedding column has the configured dimensions. */
  private async assertSchema(): Promise<void> {
    const result = await this.pool.query<{ column_type: string | null }>(`
      SELECT format_type(a.atttypid, a.atttypmod) AS column_type
        FROM pg_attribute a
       WHERE a.attrelid = to_regclass($1)
         AND a.attname = 'embedding'
         AND NOT a.attisdropped
    `, [`"${this.table}"`])
    const columnType = result.rows[0]?.column_type
    if (columnType === undefined || columnType === null) {
      throw new HarnessError(
        `memory-pgvector: table "${this.table}" has no embedding column; enable schemaAutoCreate or run schema.sql`,
        'MEMORY_SCHEMA_MISSING',
      )
    }
    const match = /^vector\((\d+)\)$/.exec(columnType)
    if (match === null || Number(match[1]) !== this.config.dimensions) {
      throw new HarnessError(
        `memory-pgvector: embedding column is ${columnType}, config declares vector(${this.config.dimensions})`,
        'MEMORY_SCHEMA_DIMENSION_MISMATCH',
      )
    }
  }

  /** Run one operation in a transaction with tenant/user settings and a scoped rollback. */
  private async withScope<T>(scope: MemoryScope, run: (client: PoolClient) => Promise<T>, signal: AbortSignal): Promise<T> {
    if (signal.aborted) throw cancelled()
    let client: PoolClient
    try {
      client = await this.pool.connect()
    } catch (error) {
      throw databaseFailed(error)
    }
    let destroy = false
    try {
      await this.query(client, 'BEGIN', [], signal)
      await this.query(client, "SELECT set_config('dsh.tenant_id', $1, true)", [scope.tenantId], signal)
      await this.query(client, "SELECT set_config('dsh.user_id', $1, true)", [scope.userId], signal)
      const value = await run(client)
      await this.query(client, 'COMMIT', [], signal)
      return value
    } catch (error) {
      // A cancelled statement may still be running on this connection; destroy
      // it instead of returning a client with unknown transaction state to the pool.
      destroy = error instanceof HarnessError && error.code === 'MEMORY_CANCELLED'
      await client.query('ROLLBACK').catch(() => undefined)
      throw error instanceof HarnessError ? error : databaseFailed(error)
    } finally {
      client.release(destroy)
    }
  }

  /** Issue one statement and reject promptly when the caller cancels. */
  private query<R extends QueryResultRow>(
    source: PoolClient,
    text: string,
    values: unknown[],
    signal: AbortSignal | undefined,
  ): Promise<QueryResult<R>> {
    if (signal?.aborted === true) return Promise.reject(cancelled())
    return new Promise<QueryResult<R>>((resolve, reject) => {
      let settled = false
      const onAbort = (): void => {
        if (settled) return
        settled = true
        reject(cancelled())
      }
      signal?.addEventListener('abort', onAbort, { once: true })
      source.query<R>(text, values).then((result) => {
        if (settled) return
        settled = true
        resolve(result)
      }, (error: unknown) => {
        if (settled) return
        settled = true
        reject(error)
      }).finally(() => {
        signal?.removeEventListener('abort', onAbort)
      })
    })
  }
}

/** Row shape returned by the similarity query. */
interface MemoryRow extends QueryResultRow {
  readonly id: string
  readonly content: string
  readonly tags: string[]
  readonly source: string | null
  readonly session_id: string | null
  readonly created_at: Date
  readonly score: number
}

/** Project one database row into the tool-facing record. */
function toHit(row: MemoryRow): MemoryHit {
  return {
    id: row.id,
    content: row.content,
    tags: row.tags,
    source: row.source,
    sessionId: row.session_id,
    createdAt: row.created_at.toISOString(),
    score: Number(row.score),
  }
}

/** pgvector accepts a bracketed decimal list as text for an explicit `::vector` cast. */
function vectorLiteral(embedding: readonly number[]): string {
  return `[${embedding.join(',')}]`
}

/** Report caller cancellation as a typed failure. */
function cancelled(): HarnessError {
  return new HarnessError('memory-pgvector: operation cancelled', 'MEMORY_CANCELLED')
}

/** Report an unexpected database failure without echoing the connection string. */
function databaseFailed(error: unknown): HarnessError {
  if (error instanceof HarnessError) return error
  const state = sqlState(error)
  return new HarnessError(
    `memory-pgvector: database operation failed${state === undefined ? '' : ` (SQLSTATE ${state})`}`,
    'MEMORY_DATABASE_FAILED',
    { cause: error },
  )
}

/** Read the PostgreSQL SQLSTATE from one thrown value. */
function sqlState(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined
  return typeof error.code === 'string' ? error.code : undefined
}
