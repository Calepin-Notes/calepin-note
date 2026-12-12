import { defineConfig } from '@adonisjs/auth'
import { sessionGuard, SessionLucidUserProvider } from '@adonisjs/auth/session'
import { tokensGuard, AccessTokensLucidUserProvider } from '@adonisjs/auth/access_tokens'
import type { InferAuthenticators, InferAuthEvents, Authenticators } from '@adonisjs/auth/types'
import type User from '#models/user'
import { isActiveAccount } from '#helpers/account_deletion'

/**
 * Session users, except an account waiting for its purge (SPEC §9): its
 * sessions are closed when it is deleted, and one the store kept anyway
 * (opened before sessions were tagged) authenticates no one.
 */
class ActiveSessionUserProvider extends SessionLucidUserProvider<typeof User> {
  override async findById(identifier: string | number | bigint) {
    const found = await super.findById(identifier)
    return found && isActiveAccount(found.getOriginal()) ? found : null
  }
}

/** MCP token users, except an account waiting for its purge (its tokens are deleted too). */
class ActiveTokensUserProvider extends AccessTokensLucidUserProvider<'accessTokens', typeof User> {
  override async findById(identifier: string | number | bigint) {
    const found = await super.findById(identifier)
    return found && isActiveAccount(found.getOriginal()) ? found : null
  }
}

const authConfig = defineConfig({
  /**
   * The SPA authenticates with a long-lived session cookie.
   */
  default: 'web',

  guards: {
    web: sessionGuard({
      useRememberMeTokens: false,
      provider: new ActiveSessionUserProvider({
        model: () => import('#models/user'),
      }),
    }),

    /**
     * Bearer tokens for the MCP server (phase 7). Declared now so the token
     * table and its ownership rules exist from the start.
     */
    api: tokensGuard({
      provider: new ActiveTokensUserProvider({
        tokens: 'accessTokens',
        model: () => import('#models/user'),
      }),
    }),
  },
})

export default authConfig

declare module '@adonisjs/auth/types' {
  export interface Authenticators extends InferAuthenticators<typeof authConfig> {}
}
declare module '@adonisjs/core/types' {
  interface EventsList extends InferAuthEvents<Authenticators> {}
}
