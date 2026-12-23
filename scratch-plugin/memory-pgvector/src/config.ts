/**
 * Plugin configuration: resolved, validated values plus the cross-field checks
 * schemastery cannot express (fixed user identity, table identifier, limits).
 *
 * @module dsh-memory-pgvector/config
 */

import type { Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { HarnessError } from '@deepseek-ai/dsh-llm'

/** Where the per-user memory scope takes its user identifier from. */
export type UserIdSource = 'anonymous' | 'account' | 'fixed'

/**
 * Plugin config as the plugin receives it. The six recall and tool fields are
 * `Volatile` references so the web settings card can change them without
 * remounting the plugin; every other field applies at the next load.
 */
export interface Config {
  /** PostgreSQL connection string, for example `postgres://user:pass@host/db`. */
  connectionString: string
  /** Tenant identifier written on every row; one deployment or organization per value. */
  tenantId: string
  /**
   * User identity source. `anonymous` uses the harness-home anonymous id,
   * `account` uses the signed-in DeepSeek account id, and `fixed` uses
   * {@link Config.userId} (a host application passes an authenticated id there).
   */
  userIdSource?: UserIdSource
  /** Required when `userIdSource` is `fixed`; ignored otherwise. */
  userId?: string
  /** Unqualified table name. Must match `^[a-z_][a-z0-9_]{0,62}$`. */
  table?: string
  /** Embedding dimensions; must match the configured embedding model and the `vector(n)` column. */
  dimensions: number
  /** OpenAI-compatible embeddings endpoint and model. */
  embedding: {
    /** API base URL, normally ending in `/v1` (or the full `.../embeddings` URL). */
    baseUrl: string
    /** Provider model name. */
    model: string
    /** Inline API key; prefer {@link EmbeddingConfig.apiKeyEnv}. */
    apiKey?: string
    /** Environment variable holding the API key. Default `MEMORY_EMBEDDING_API_KEY`. */
    apiKeyEnv?: string
    /** Per-request timeout in milliseconds. Default `30000`. */
    timeoutMs?: number
  }
  /** Whether the first step of a turn recalls memories automatically. Default `true`. */
  autoRecallEnabled: Volatile<boolean>
  /** Recalled rows per turn, 1-20. Default `3`. */
  autoRecallLimit: Volatile<number>
  /** Minimum cosine similarity for automatic recall, 0-1. Default `0.55`. */
  autoRecallMinScore: Volatile<number>
  /** Character budget for the injected memory block, 200-20000. Default `2000`. */
  autoRecallMaxChars: Volatile<number>
  /** Default result count for the explicit `memory_search` tool, 1-20. Default `5`. */
  toolLimit: Volatile<number>
  /** Default cosine floor for the explicit `memory_search` tool, 0-1. Default `0.3`. */
  toolMinScore: Volatile<number>
  /** Connection pool size. Default `5`. */
  poolMax?: number
  /** PostgreSQL statement timeout in milliseconds. Default `15000`. */
  statementTimeoutMs?: number
  /** Create the extension, table, and indexes at activation. Default `true`. */
  schemaAutoCreate?: boolean
  /** Create the HNSW cosine index during auto-create. Default `true`. */
  hnswIndex?: boolean
  /** Register the short system-prompt memory guidance section. Default `true`. */
  instructions?: boolean
}

/** Config after defaults and cross-field validation. */
export interface ResolvedConfig {
  readonly connectionString: string
  readonly tenantId: string
  readonly userIdSource: UserIdSource
  readonly userId: string | undefined
  readonly table: string
  readonly dimensions: number
  readonly embedding: {
    readonly baseUrl: string
    readonly model: string
    readonly apiKey: string | undefined
    readonly apiKeyEnv: string
    readonly timeoutMs: number
  }
  readonly poolMax: number
  readonly statementTimeoutMs: number
  readonly schemaAutoCreate: boolean
  readonly hnswIndex: boolean
  readonly instructions: boolean
}

/** Schemastery validation for {@link Config}. */
export const Config = z.object({
  connectionString: z.string().required(),
  tenantId: z.string().required(),
  userIdSource: z.union([z.const('anonymous'), z.const('account'), z.const('fixed')]).default('anonymous'),
  userId: z.string(),
  table: z.string().default('dsh_memories'),
  dimensions: z.number().step(1).min(1).max(8192).required(),
  embedding: z.object({
    baseUrl: z.string().required(),
    model: z.string().required(),
    apiKey: z.string(),
    apiKeyEnv: z.string().default('MEMORY_EMBEDDING_API_KEY'),
    timeoutMs: z.number().step(1).min(1000).max(120000).default(30000),
  }).required(),
  autoRecallEnabled: z.boolean().default(true).volatile(),
  autoRecallLimit: z.number().step(1).min(1).max(20).default(3).volatile(),
  autoRecallMinScore: z.number().min(0).max(1).default(0.55).volatile(),
  autoRecallMaxChars: z.number().step(1).min(200).max(20000).default(2000).volatile(),
  toolLimit: z.number().step(1).min(1).max(20).default(5).volatile(),
  toolMinScore: z.number().min(0).max(1).default(0.3).volatile(),
  poolMax: z.number().step(1).min(1).max(50).default(5),
  statementTimeoutMs: z.number().step(1).min(1000).max(300000).default(15000),
  schemaAutoCreate: z.boolean().default(true),
  hnswIndex: z.boolean().default(true),
  instructions: z.boolean().default(true),
})

/** Table names are interpolated into DDL, so only a plain identifier is accepted. */
const TABLE_NAME = /^[a-z_][a-z0-9_]{0,62}$/

/**
 * Apply defaults and reject values that would break isolation or DDL.
 * @param config - schemastery-validated plugin config.
 * @returns the config with every default materialized and cross-field rules applied.
 * @throws a `HarnessError` with code `MEMORY_INVALID_CONFIG` when a cross-field rule fails.
 */
export function resolveConfig(config: Config): ResolvedConfig {
  const tenantId = config.tenantId.trim()
  if (tenantId === '') fail('tenantId must not be empty')
  if (tenantId.length > 200) fail('tenantId must be at most 200 characters')

  const userIdSource = config.userIdSource ?? 'anonymous'
  const userId = config.userId?.trim()
  if (userIdSource === 'fixed' && (userId === undefined || userId === '')) {
    fail('userId is required when userIdSource is "fixed"')
  }
  if (userId !== undefined && userId.length > 200) fail('userId must be at most 200 characters')

  const table = config.table ?? 'dsh_memories'
  if (!TABLE_NAME.test(table)) fail(`table must match ${String(TABLE_NAME)}`)

  const dimensions = config.dimensions
  if (!Number.isInteger(dimensions) || dimensions < 1 || dimensions > 8192) {
    fail('dimensions must be an integer between 1 and 8192')
  }

  const baseUrl = config.embedding.baseUrl.trim()
  if (baseUrl === '' || !/^https?:\/\//.test(baseUrl)) fail('embedding.baseUrl must be an http(s) URL')
  const model = config.embedding.model.trim()
  if (model === '') fail('embedding.model must not be empty')

  return {
    connectionString: config.connectionString,
    tenantId,
    userIdSource,
    userId: userIdSource === 'fixed' ? userId : undefined,
    table,
    dimensions,
    embedding: {
      baseUrl,
      model,
      apiKey: config.embedding.apiKey,
      apiKeyEnv: config.embedding.apiKeyEnv ?? 'MEMORY_EMBEDDING_API_KEY',
      timeoutMs: config.embedding.timeoutMs ?? 30000,
    },
    poolMax: config.poolMax ?? 5,
    statementTimeoutMs: config.statementTimeoutMs ?? 15000,
    schemaAutoCreate: config.schemaAutoCreate ?? true,
    hnswIndex: config.hnswIndex ?? true,
    instructions: config.instructions ?? true,
  }
}

/** The live-editable recall and tool limits, read at operation time. */
export interface LiveSettings {
  /** @returns whether automatic recall runs for the next turn. */
  autoRecallEnabled(): boolean
  /** @returns rows recalled per turn, 1-20. */
  autoRecallLimit(): number
  /** @returns the automatic-recall cosine floor, 0-1. */
  autoRecallMinScore(): number
  /** @returns the injected memory block's character budget. */
  autoRecallMaxChars(): number
  /** @returns the `memory_search` default result count, 1-20. */
  toolLimit(): number
  /** @returns the `memory_search` default cosine floor, 0-1. */
  toolMinScore(): number
}

/**
 * Read the live fields through their references. Callers capture the values
 * they need once per operation, so one request never mixes two revisions.
 * @param config - parsed plugin config carrying the volatile references.
 * @returns accessors for the current live limits.
 */
export function liveSettings(config: Config): LiveSettings {
  return {
    autoRecallEnabled: () => config.autoRecallEnabled.get(),
    autoRecallLimit: () => config.autoRecallLimit.get(),
    autoRecallMinScore: () => config.autoRecallMinScore.get(),
    autoRecallMaxChars: () => config.autoRecallMaxChars.get(),
    toolLimit: () => config.toolLimit.get(),
    toolMinScore: () => config.toolMinScore.get(),
  }
}

/** Reject an unusable configuration with one actionable message. */
function fail(message: string): never {
  throw new HarnessError(`memory-pgvector: ${message}`, 'MEMORY_INVALID_CONFIG')
}
