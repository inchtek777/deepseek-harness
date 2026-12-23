/**
 * Per-user personal memory for DeepSeek Harness, stored in PostgreSQL with
 * pgvector. One plugin instance serves one tenant; each call is scoped to the
 * configured tenant plus a user identity the model never controls.
 *
 * @module dsh-memory-pgvector
 */

import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-system-prompt'
// Type-only: the optional `settings` service this plugin's card replaces.
import type {} from '@deepseek-ai/dsh-settings'
import { Config, liveSettings, resolveConfig } from './config.ts'
import type { Config as MemoryConfig } from './config.ts'
import { EmbeddingClient } from './embedding.ts'
import { resolveScope as resolveMemoryScope } from './identity.ts'
import type { MemoryScope } from './identity.ts'
import { registerAutoRecall } from './recall.ts'
import { PgVectorMemoryStore } from './store.ts'
import { registerMemoryTools } from './tools.ts'

export { Config }
export type { Config as MemoryPgvectorConfig } from './config.ts'
export type { MemoryScope } from './identity.ts'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'memory-pgvector'

/** Tool registry and agent registry (for `agent/pre-step` recall). */
export const inject = ['tools', 'agents']

/** Stable system guidance; recorded as a system section when admitted. */
const INSTRUCTIONS = `Personal memory is available through memory_save, memory_search, and memory_forget.
- Save durable preferences, facts, and decisions with memory_save when the user asks you to remember them or states a lasting preference.
- Search with memory_search before answering when earlier preferences or facts may matter.
- Memories are private to the current user. Never claim to remember something you did not save or retrieve.`

/**
 * Mount storage, tools, and optional recall.
 * @param ctx - plugin context; its disposal closes the pool and unregisters contributions.
 * @param config - plugin config from cordis.yml.
 * @throws a `HarnessError` when configuration is invalid or the schema cannot be prepared.
 */
export async function apply(ctx: Context, config: MemoryConfig): Promise<void> {
  const resolved = resolveConfig(config)
  const live = liveSettings(config)
  const store = new PgVectorMemoryStore(resolved, { warn: (message) => { ctx.logger.warn(message) } })
  const embedder = new EmbeddingClient(resolved.embedding, resolved.dimensions)
  ctx.effect(() => () => store.close())
  // The web client ships its own card, so the Settings service must not also
  // generate one from the schema. Optional: the plugin runs without Settings.
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })

  await store.init()

  const resolveScope = (): Promise<MemoryScope> => resolveMemoryScope(ctx, resolved)
  registerMemoryTools(ctx, {
    store,
    embedder,
    resolveScope,
    defaults: { limit: live.toolLimit, minScore: live.toolMinScore },
  })
  registerAutoRecall(ctx, {
    settings: live,
    store,
    embedder,
    resolveScope,
  })
  if (resolved.instructions) registerInstructions(ctx)
}

/** Register the short usage section when the composition provides system prompts. */
function registerInstructions(ctx: Context): void {
  const systemPrompt = ctx.get('systemPrompt')
  if (systemPrompt === undefined) return
  ctx.effect(() => systemPrompt.section({
    name: 'memory-pgvector:usage',
    order: 900,
    text: INSTRUCTIONS,
    interpolate: false,
    retirement: 'Personal memory tools are no longer available.',
  }))
}
