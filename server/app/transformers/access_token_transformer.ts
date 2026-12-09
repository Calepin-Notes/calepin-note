import type { AccessToken } from '@adonisjs/auth/access_tokens'
import type { AccessTokenSummary } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { tokenAbility } from '#helpers/access_tokens'

const toIso = (date: Date) => date.toISOString()

/**
 * A token as listed in the settings (`AccessTokenSummary`): never its
 * secret, hash, type or owner.
 */
export default class AccessTokenTransformer extends BaseTransformer<AccessToken> {
  toObject(): AccessTokenSummary {
    const token = this.resource
    return {
      id: Number(token.identifier),
      name: token.name ?? '',
      ability: tokenAbility(token.abilities),
      created_at: toIso(token.createdAt),
      last_used_at: token.lastUsedAt ? toIso(token.lastUsedAt) : null,
    }
  }
}
