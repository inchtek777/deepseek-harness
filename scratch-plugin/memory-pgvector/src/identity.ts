/**
 * Resolve the per-user scope. The model never supplies either identifier:
 * `tenantId` comes from trusted configuration and `userId` from one explicit
 * source, so a tool call cannot widen its own scope.
 *
 * @module dsh-memory-pgvector/identity
 */

import type { Context } from '@deepseek-ai/cordis'
import { getOrCreateAnonymousUserId } from '@deepseek-ai/dsh-anonymous-user-id'
import type {} from '@deepseek-ai/dsh-deepseek-account'
import { HarnessError } from '@deepseek-ai/dsh-llm'
import type { ResolvedConfig } from './config.ts'

/** The tenant/user pair every row and query is bound to. */
export interface MemoryScope {
  readonly tenantId: string
  readonly userId: string
}

/**
 * Build the scope for the current call.
 * @param ctx - plugin context; the account service is read when configured.
 * @param config - resolved plugin config.
 * @returns the configured tenant and the resolved user identifier.
 * @throws a `HarnessError` with code `MEMORY_IDENTITY_UNAVAILABLE` when the selected source has no identity.
 */
export async function resolveScope(ctx: Context, config: ResolvedConfig): Promise<MemoryScope> {
  return { tenantId: config.tenantId, userId: await resolveUserId(ctx, config) }
}

/** Resolve one user identifier from the configured source. */
async function resolveUserId(ctx: Context, config: ResolvedConfig): Promise<string> {
  switch (config.userIdSource) {
    case 'anonymous':
      return getOrCreateAnonymousUserId()
    case 'fixed': {
      if (config.userId === undefined) {
        throw new HarnessError('memory-pgvector: userId is not configured', 'MEMORY_IDENTITY_UNAVAILABLE')
      }
      return config.userId
    }
    case 'account': {
      const account = ctx.get('deepseekAccount')
      if (account === undefined) {
        throw new HarnessError(
          'memory-pgvector: userIdSource "account" requires the dsh-deepseek-account plugin',
          'MEMORY_IDENTITY_UNAVAILABLE',
        )
      }
      const identity = await account.getDeviceIdentity()
      if (identity.userId === undefined) {
        throw new HarnessError(
          'memory-pgvector: no signed-in DeepSeek account identity is available',
          'MEMORY_IDENTITY_UNAVAILABLE',
        )
      }
      return String(identity.userId)
    }
  }
}
