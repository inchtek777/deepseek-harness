/**
 * Optional automatic recall. Before the first step of a turn, the latest user
 * message is embedded and the nearest saved memories are appended as one
 * durable user-role message. Because the message enters through the pre-step
 * decision, it is logged and replayable like any other admitted input.
 *
 * @module dsh-memory-pgvector/recall
 */

import type { Context } from '@deepseek-ai/cordis'
import type { PreStepDecision } from '@deepseek-ai/dsh-agent'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { ContextFormed, UserMessage } from '@deepseek-ai/dsh-llm'
import type { LiveSettings } from './config.ts'
import type { EmbeddingClient } from './embedding.ts'
import type { MemoryScope } from './identity.ts'
import type { MemoryHit, PgVectorMemoryStore } from './store.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    /**
     * One automatic recall block appended behind the user input it supports.
     * @persistenceAttribution
     */
    'memory-pgvector': { kind: 'memory-pgvector' } & ContextFormed
  }
}

/** Recall settings and collaborators. */
export interface RecallDeps {
  readonly settings: LiveSettings
  readonly store: PgVectorMemoryStore
  readonly embedder: EmbeddingClient
  readonly resolveScope: () => Promise<MemoryScope>
}

/** Stable attribution and section name for the injected block. */
const SOURCE_KIND = 'memory-pgvector'

/**
 * Register the pre-step listener. Recall failures never fail the turn: the
 * listener logs and delegates the original decision.
 * @param ctx - plugin context whose disposal removes the listener.
 * @param deps - recall settings and collaborators.
 */
export function registerAutoRecall(ctx: Context, deps: RecallDeps): void {
  ctx.on('agent/pre-step', async ({ step, signal }, next): Promise<PreStepDecision> => {
    const decision = await next()
    if (decision.kind === 'reject' || signal.aborted || step !== 1) return decision
    if (!deps.settings.autoRecallEnabled()) return decision
    const input = decision.messages.findLast((message) => message.source.kind === 'user')
    if (input === undefined) return decision
    const query = userText(input)
    if (query === '') return decision
    try {
      const limit = deps.settings.autoRecallLimit()
      const minScore = deps.settings.autoRecallMinScore()
      const maxChars = deps.settings.autoRecallMaxChars()
      const scope = await deps.resolveScope()
      const embedding = await deps.embedder.embed(query.slice(0, 2000), signal)
      const hits = await deps.store.search(scope, embedding, limit, minScore, signal)
      if (hits.length === 0) return decision
      return { ...decision, messages: decision.messages.concat(memoryMessage(renderMemories(hits, maxChars))) }
    } catch (error) {
      if (signal.aborted) return decision
      ctx.logger.warn(`memory-pgvector: automatic recall skipped: ${error instanceof Error ? error.message : String(error)}`)
      return decision
    }
  }, { prepend: true })
}

/** Extract the text blocks of one admitted user message. */
function userText(message: UserMessage): string {
  const parts: string[] = []
  for (const block of message.content) {
    if (block.type === 'text') parts.push(block.text)
  }
  return parts.join('\n').trim()
}

/** Build the durable recall message carrying the plugin's source attribution. */
function memoryMessage(text: string): UserMessage {
  return createUserMessage({
    content: [{ type: 'text', text: `<memory-context>\n${text}\n</memory-context>` }],
    source: { kind: SOURCE_KIND, form: 'snapshot', sections: [{ name: SOURCE_KIND, text }] },
  })
}

/** Render recalled memories within the configured character budget. */
function renderMemories(hits: readonly MemoryHit[], maxChars: number): string {
  let output = `Saved personal memories relevant to this message (${hits.length}):`
  for (const hit of hits) {
    const line = `\n- [${hit.id}] ${hit.content.replace(/\s+/g, ' ').slice(0, 400)} (score ${hit.score.toFixed(3)})`
    if (output.length + line.length > maxChars) break
    output += line
  }
  return output
}
