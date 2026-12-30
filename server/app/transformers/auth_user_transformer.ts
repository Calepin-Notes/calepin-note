import type User from '#models/user'
import type { AuthUser } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import env from '#start/env'
import { isVerificationExempt } from '#helpers/verification_exempt'

/**
 * Profile of the signed-in user. Matches `AuthUser` from @calepin/shared.
 */
export default class AuthUserTransformer extends BaseTransformer<User> {
  toObject(): AuthUser {
    return {
      id: this.resource.id,
      email: this.resource.email,
      emailVerified: this.resource.isEmailVerified,
      verificationExempt: isVerificationExempt(
        this.resource.email,
        env.get('EMAIL_VERIFICATION_EXEMPT')
      ),
      locale: this.resource.locale,
      timeZone: this.resource.timeZone,
      // These are undefined on a model that was just created: null in the database.
      theme: this.resource.theme ?? null,
      themeStepSeen: Boolean(this.resource.themeStepSeenAt),
      onboardingCompleted: Boolean(this.resource.onboardingCompletedAt),
      lastSeenVersion: this.resource.lastSeenVersion ?? null,
      mcpEnabled: this.resource.mcpEnabled,
      assistantSettings: this.resource.assistantSettings ?? null,
      twoFactorEnabled: this.resource.isTwoFactorEnabled,
      plan: this.resource.plan,
      createdAt: this.resource.createdAt.toISO()!,
    }
  }
}
