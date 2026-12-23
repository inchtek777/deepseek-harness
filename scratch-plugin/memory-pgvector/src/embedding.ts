/**
 * OpenAI-compatible embedding client. The provider response crosses a wire
 * boundary, so its JSON is validated before any vector reaches PostgreSQL.
 *
 * @module dsh-memory-pgvector/embedding
 */

import { HarnessError } from '@deepseek-ai/dsh-llm'
import type { ResolvedConfig } from './config.ts'

/** Calls `POST <baseUrl>/embeddings` and returns one vector per input text. */
export class EmbeddingClient {
  private readonly endpoint: string
  private readonly apiKey: string | undefined

  /**
   * @param config - resolved embedding settings.
   * @param dimensions - required vector length; a provider mismatch fails loudly.
   */
  constructor(
    private readonly config: ResolvedConfig['embedding'],
    private readonly dimensions: number,
  ) {
    const base = config.baseUrl.replace(/\/+$/, '')
    this.endpoint = base.endsWith('/embeddings') ? base : `${base}/embeddings`
    const inline = config.apiKey?.trim()
    this.apiKey = inline !== undefined && inline !== '' ? inline : process.env[config.apiKeyEnv]?.trim()
  }

  /**
   * Embed one text.
   * @param text - non-empty input text.
   * @param signal - caller cancellation; the request also has its own timeout.
   * @returns a finite vector of the configured dimensions.
   * @throws a `HarnessError` with `MEMORY_EMBEDDING_FAILED`, `MEMORY_EMBEDDING_AUTH`, or `MEMORY_EMBEDDING_DIMENSION_MISMATCH`.
   */
  async embed(text: string, signal: AbortSignal): Promise<number[]> {
    if (text.trim() === '') {
      throw new HarnessError('memory-pgvector: cannot embed empty text', 'MEMORY_EMBEDDING_FAILED')
    }

    const headers: Record<string, string> = { 'content-type': 'application/json' }
    if (this.apiKey !== undefined) headers.authorization = `Bearer ${this.apiKey}`

    let response: Response
    try {
      response = await fetch(this.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ model: this.config.model, input: text }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(this.config.timeoutMs)]),
      })
    } catch (error) {
      if (signal.aborted) {
        throw new HarnessError('memory-pgvector: embedding request cancelled', 'MEMORY_CANCELLED', { cause: error })
      }
      throw new HarnessError('memory-pgvector: embedding request failed', 'MEMORY_EMBEDDING_FAILED', { cause: error })
    }

    if (response.status === 401 || response.status === 403) {
      throw new HarnessError(
        `memory-pgvector: embedding endpoint rejected the credential (HTTP ${response.status})`,
        'MEMORY_EMBEDDING_AUTH',
      )
    }
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 300)
      throw new HarnessError(
        `memory-pgvector: embedding endpoint returned HTTP ${response.status}${detail === '' ? '' : `: ${detail}`}`,
        'MEMORY_EMBEDDING_FAILED',
      )
    }

    const payload: unknown = await response.json().catch((error: unknown) => {
      throw new HarnessError('memory-pgvector: embedding endpoint returned invalid JSON', 'MEMORY_EMBEDDING_FAILED', { cause: error })
    })
    const vector = readFirstEmbedding(payload)
    if (vector.length !== this.dimensions) {
      throw new HarnessError(
        `memory-pgvector: embedding model returned ${vector.length} dimensions, config declares ${this.dimensions}`,
        'MEMORY_EMBEDDING_DIMENSION_MISMATCH',
      )
    }
    if (!vector.every(Number.isFinite)) {
      throw new HarnessError('memory-pgvector: embedding contains a non-finite value', 'MEMORY_EMBEDDING_FAILED')
    }
    return vector
  }
}

/** Read `data[0].embedding` from an OpenAI-compatible response without trusting its JSON. */
function readFirstEmbedding(payload: unknown): number[] {
  if (!isRecord(payload)) throw invalidResponse()
  const data = payload.data
  if (!Array.isArray(data) || data.length === 0) throw invalidResponse()
  const first = data[0]
  if (!isRecord(first)) throw invalidResponse()
  const embedding = first.embedding
  if (!Array.isArray(embedding)) throw invalidResponse()
  const vector: number[] = []
  for (const value of embedding) {
    if (typeof value !== 'number') throw invalidResponse()
    vector.push(value)
  }
  return vector
}

/** Narrow one JSON object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** One stable response-shape failure. */
function invalidResponse(): HarnessError {
  return new HarnessError('memory-pgvector: embedding endpoint returned an unexpected response', 'MEMORY_EMBEDDING_FAILED')
}
