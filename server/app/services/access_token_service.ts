import { inject } from '@adonisjs/core'
import type { AccessToken } from '@adonisjs/auth/access_tokens'
import type { CreateAccessTokenInput } from '@calepin/shared'
import User from '#models/user'
import PlanService from '#services/plan_service'
import { isUniqueViolation } from '#helpers/pg_errors'
import {
  AccessTokenLimitReachedError,
  AccessTokenNameTakenError,
  AccessTokenNotFoundError,
} from '#exceptions/token_errors'
import { PlanMcpNotIncludedError } from '#exceptions/plan_errors'

/** A token just created, with its secret (shown once). */
export interface CreatedAccessToken {
  token: AccessToken
  secret: string
}

/**
 * MCP tokens of a user (SPEC §9, §10): stored hashed by the auth access
 * tokens provider, always looked up with their owner, so that a token of
 * another account behaves like a missing one. No expiry: a token lives
 * until it is revoked. MCP access and the number of tokens an account may
 * hold come from `PlanService`.
 */
@inject()
export default class AccessTokenService {
  constructor(private plans: PlanService) {}

  /**
   * The user's tokens, most recent first.
   */
  async list(user: User): Promise<AccessToken[]> {
    const tokens = await User.accessTokens.all(user)
    return tokens.toSorted((a, b) => Number(b.identifier) - Number(a.identifier))
  }

  /**
   * Creates a token. Its name is unique per account.
   *
   * @throws PlanMcpNotIncludedError when the plan has no MCP access,
   * AccessTokenLimitReachedError when the account holds as many tokens as
   * its plan allows, AccessTokenNameTakenError
   */
  async create(user: User, input: CreateAccessTokenInput): Promise<CreatedAccessToken> {
    await this.assertMayCreate(user)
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

  /**
   * Plan checks before a creation. The count is read without a lock: two
   * creations at the same instant may overshoot a cap by one, which the
   * hourly creation limiter keeps negligible.
   */
  private async assertMayCreate(user: User): Promise<void> {
    if (!this.plans.canUseMcp(user)) {
      throw new PlanMcpNotIncludedError()
    }
    const max = this.plans.maxAccessTokens(user)
    if (max === null) return
    const held = await User.accessTokens.all(user)
    if (held.length >= max) {
      throw new AccessTokenLimitReachedError()
    }
  }
}
