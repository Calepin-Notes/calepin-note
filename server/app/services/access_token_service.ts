import { inject } from '@adonisjs/core'
import type { AccessToken } from '@adonisjs/auth/access_tokens'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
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
   * Creates a token. Its name is unique per account. The plan checks and
   * the insert run while the account row is locked, so concurrent creations
   * never take the account past the token cap of its plan.
   *
   * @throws PlanMcpNotIncludedError when the plan has no MCP access,
   * AccessTokenLimitReachedError when the account holds as many tokens as
   * its plan allows, AccessTokenNameTakenError
   */
  async create(user: User, input: CreateAccessTokenInput): Promise<CreatedAccessToken> {
    if (!this.plans.canUseMcp(user)) {
      throw new PlanMcpNotIncludedError()
    }
    const max = this.plans.maxAccessTokens(user)
    try {
      const token =
        max === null
          ? await this.insert(user, input)
          : await db.transaction(async (trx) => {
              await this.lockAccount(user, trx)
              const held = await User.accessTokens.all(user)
              if (held.length >= max) {
                throw new AccessTokenLimitReachedError()
              }
              return this.insert(user, input)
            })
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

  private insert(user: User, input: CreateAccessTokenInput): Promise<AccessToken> {
    return User.accessTokens.create(user, [input.ability], { name: input.name })
  }

  /**
   * Locks the account row until `trx` ends, so that a concurrent creation
   * for the same account waits here and then counts the token created
   * meanwhile.
   *
   * The tokens provider cannot take a transaction: its insert runs on
   * another connection, and the foreign key check of that insert takes a
   * KEY SHARE lock on the account row. `FOR NO KEY UPDATE` does not conflict
   * with it (`FOR UPDATE` would wait on ourselves), yet still serializes two
   * creations of the same account. Lucid has no helper for that lock mode,
   * hence the parameterized raw query.
   */
  private async lockAccount(user: User, trx: TransactionClientContract): Promise<void> {
    await trx.rawQuery('SELECT id FROM ?? WHERE id = ? FOR NO KEY UPDATE', [User.table, user.id])
  }
}
