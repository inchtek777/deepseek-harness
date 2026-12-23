/**
 * Model-facing memory tools. Scope arguments are deliberately absent: the
 * tenant and user come from trusted configuration and identity resolution,
 * never from model-generated JSON.
 *
 * @module dsh-memory-pgvector/tools
 */

import type { Context } from '@deepseek-ai/cordis'
import { defineTool, ToolArgsError } from '@deepseek-ai/dsh-tools'
import type { EmbeddingClient } from './embedding.ts'
import type { MemoryScope } from './identity.ts'
import type { MemoryHit, PgVectorMemoryStore } from './store.ts'

/** Tool limits shared by the registrations. */
export interface ToolDefaults {
  /** @returns the current default result count. */
  readonly limit: () => number
  /** @returns the current default cosine floor. */
  readonly minScore: () => number
}

/** Everything the tool bodies need, captured per apply call. */
export interface ToolDeps {
  readonly store: PgVectorMemoryStore
  readonly embedder: EmbeddingClient
  readonly resolveScope: () => Promise<MemoryScope>
  readonly defaults: ToolDefaults
}

/** Maximum stored content length; personal memory is for durable facts, not documents. */
const MAX_CONTENT_CHARS = 8000
/** Maximum search query length sent to the embedding provider. */
const MAX_QUERY_CHARS = 2000
/** Tags per memory and per-tag length. */
const MAX_TAGS = 20
const MAX_TAG_CHARS = 64
/** Tool call limits, kept below the plugin's auto-recall limits. */
const MAX_TOOL_LIMIT = 20
/** One canonical UUID, any version; ids are generated with v4. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Register `memory_save`, `memory_search`, and `memory_forget`.
 * @param ctx - plugin context whose disposal unregisters the tools.
 * @param deps - store, embedder, scope resolver, and defaults.
 */
export function registerMemoryTools(ctx: Context, deps: ToolDeps): void {
  ctx.tools.register(defineTool({
    name: 'memory_save',
    description: 'Save one durable personal memory for the current user. Use this when the user asks you to remember something or states a lasting preference, fact, or decision. Content must be self-contained because it is retrieved without this conversation.',
    parameters: {
      content: {
        type: 'string',
        required: true,
        description: 'One self-contained fact, preference, or decision to remember.',
      },
      tags: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional labels, at most 20.',
      },
      source: {
        type: 'string',
        description: 'Optional provenance note, such as the document or conversation name.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { id: { type: 'string', required: true, description: 'Stored memory id.' } },
      },
      render: (_args, value) => [{ type: 'text', text: `Saved memory ${value.id}.` }],
    },
    presentCall: (args) => ({ card: 'generic', kind: 'read', title: `Save memory: ${truncate(args.content, 60)}` }),
    async execute(args, exec) {
      const content = args.content.trim()
      if (content === '') throw new ToolArgsError(['content must not be empty'])
      if (content.length > MAX_CONTENT_CHARS) {
        throw new ToolArgsError([`content must be at most ${MAX_CONTENT_CHARS} characters`])
      }
      const tags = normalizeTags(args.tags)
      const scope = await deps.resolveScope()
      const embedding = await deps.embedder.embed(content, exec.signal)
      const id = await deps.store.save(scope, {
        content,
        tags,
        source: normalizeOptional(args.source),
        sessionId: exec.agent === undefined ? undefined : String(exec.agent.id),
        embedding,
      }, exec.signal)
      return { id }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'memory_search',
    description: 'Search the current user\'s saved personal memories by meaning. Use this before answering when earlier preferences, facts, or decisions may matter. Returns saved memory ids, content, tags, and similarity scores.',
    parameters: {
      query: {
        type: 'string',
        required: true,
        description: 'What to look for, phrased as a question or topic.',
      },
      limit: {
        type: 'number',
        description: `Maximum results, 1-${MAX_TOOL_LIMIT}.`,
      },
      minScore: {
        type: 'number',
        description: 'Minimum cosine similarity, 0-1. Omit to use the configured default.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          hits: {
            type: 'array',
            required: true,
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', required: true },
                content: { type: 'string', required: true },
                tags: { type: 'array', required: true, items: { type: 'string' } },
                score: { type: 'number', required: true },
                createdAt: { type: 'string', required: true },
              },
            },
          },
          total: { type: 'integer', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: renderHits(value.hits) }],
    },
    presentCall: (args) => ({ card: 'generic', kind: 'search', title: `Search memory: ${truncate(args.query, 60)}` }),
    async execute(args, exec) {
      const query = args.query.trim()
      if (query === '') throw new ToolArgsError(['query must not be empty'])
      const limit = normalizeLimit(args.limit, deps.defaults.limit())
      const minScore = normalizeScore(args.minScore, deps.defaults.minScore())
      const scope = await deps.resolveScope()
      const embedding = await deps.embedder.embed(query.slice(0, MAX_QUERY_CHARS), exec.signal)
      const hits = await deps.store.search(scope, embedding, limit, minScore, exec.signal)
      return {
        hits: hits.map((hit) => ({
          id: hit.id,
          content: hit.content,
          tags: [...hit.tags],
          score: hit.score,
          createdAt: hit.createdAt,
        })),
        total: hits.length,
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'memory_forget',
    description: 'Delete one saved personal memory by id. Only the current user\'s memories can be deleted. Use this when the user asks you to forget a specific memory.',
    parameters: {
      id: {
        type: 'string',
        required: true,
        description: 'Memory id returned by memory_save or memory_search.',
      },
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: { deleted: { type: 'boolean', required: true } },
      },
      render: (_args, value) => [{ type: 'text', text: value.deleted ? 'Memory deleted.' : 'No matching memory was found in this user\'s scope.' }],
    },
    presentCall: (args) => ({ card: 'generic', title: `Forget memory ${truncate(args.id, 36)}` }),
    async execute(args, exec) {
      if (!UUID.test(args.id.trim())) throw new ToolArgsError(['id must be a UUID'])
      const scope = await deps.resolveScope()
      const deleted = await deps.store.forget(scope, args.id.trim(), exec.signal)
      return { deleted }
    },
  }))
}

/** Normalize and bound model-supplied tags. */
function normalizeTags(tags: readonly string[] | undefined): string[] {
  if (tags === undefined) return []
  const normalized: string[] = []
  for (const tag of tags) {
    const value = tag.trim()
    if (value === '') continue
    if (value.length > MAX_TAG_CHARS) {
      throw new ToolArgsError([`each tag must be at most ${MAX_TAG_CHARS} characters`])
    }
    normalized.push(value)
  }
  const unique = [...new Set(normalized)]
  if (unique.length > MAX_TAGS) throw new ToolArgsError([`tags accepts at most ${MAX_TAGS} entries`])
  return unique
}

/** Trim one optional string and collapse an empty value to undefined. */
function normalizeOptional(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed === undefined || trimmed === '' ? undefined : trimmed
}

/** Validate and clamp the requested result count. */
function normalizeLimit(limit: number | undefined, fallback: number): number {
  if (limit === undefined) return fallback
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_TOOL_LIMIT) {
    throw new ToolArgsError([`limit must be an integer between 1 and ${MAX_TOOL_LIMIT}`])
  }
  return limit
}

/** Validate the requested similarity floor. */
function normalizeScore(score: number | undefined, fallback: number): number {
  if (score === undefined) return fallback
  if (!Number.isFinite(score) || score < 0 || score > 1) {
    throw new ToolArgsError(['minScore must be a number between 0 and 1'])
  }
  return score
}

/** Model-facing rendering of search hits. */
function renderHits(hits: readonly { id: string; content: string; tags: readonly string[]; score: number }[]): string {
  if (hits.length === 0) return 'No matching memories.'
  return hits.map((hit, index) => {
    const tags = hit.tags.length === 0 ? '' : `, tags: ${hit.tags.join(', ')}`
    return `${index + 1}. [${hit.id}] ${truncate(hit.content.replace(/\s+/g, ' '), 400)} (score ${hit.score.toFixed(3)}${tags})`
  }).join('\n')
}

/** Bound one display string without splitting a surrogate pair. */
function truncate(value: string, max: number): string {
  const characters = [...value]
  return characters.length <= max ? value : `${characters.slice(0, max).join('')}…`
}

export type { MemoryHit }
