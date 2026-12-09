import type { AccessToken } from '@adonisjs/auth/access_tokens'
import type { CreateAccessTokenInput } from '@calepin/shared'
import User from '#models/user'
import { isUniqueViolation } from '#helpers/pg_errors'
import { AccessTokenNameTakenError, AccessTokenNotFoundError } from '#exceptions/token_errors'

/** A token just created, with its secret (shown once). */
export interface CreatedAccessToken {
  token: AccessToken
  secret: string
}

/**
 * MCP tokens of a user (SPEC §9, §10): stored hashed by the auth access
 * tokens provider, always looked up with their owner, so that a token of
 * another account behaves like a missing one. No expiry: a token lives
 * until it is revoked. The number of tokens per plan comes with
 * `PlanService` (phase 13).
 */
export default class AccessTokenService {
  /**
   * The user's tokens, most recent first.
   */
  async list(user: User): Promise<AccessToken[]> {
    const tokens = await User.accessTokens.all(user)
    return tokens.toSorted((a, b) => Number(b.identifier) - Number(a.identifier))
  }

  /**
   * Creates a token. Its name is unique per account.
   */
  async create(user: User, input: CreateAccessTokenInput): Promise<CreatedAccessToken> {
    try {
      const token = await User.accessTokens.create(user, [input.ability], { name: input.name })
      return { token, secret: token.value!.release() }
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AccessTokenNameTakenError()
      }
      throw error
    }
  }

  /**
   * Revokes (deletes) a token: it stops working at once. Its activity
   * rows keep the token name.
   */
  async revoke(user: User, tokenId: number): Promise<void> {
    const deleted = await User.accessTokens.delete(user, tokenId)
    if (deleted === 0) {
      throw new AccessTokenNotFoundError()
    }
  }
}
