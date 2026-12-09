import type User from '#models/user'
import type { AuthUser } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'

/**
 * Profile of the signed-in user. Matches `AuthUser` from @calepin/shared.
 */
export default class AuthUserTransformer extends BaseTransformer<User> {
  toObject(): AuthUser {
    return {
      id: this.resource.id,
      email: this.resource.email,
      emailVerified: this.resource.isEmailVerified,
      locale: this.resource.locale,
      timeZone: this.resource.timeZone,
      plan: this.resource.plan,
      createdAt: this.resource.createdAt.toISO()!,
    }
  }
}
