import type User from '#models/user'
import type { AccountExportProfile } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { toIsoDateTime, toIsoDateTimeOrNull } from '#helpers/iso_date_time'

/**
 * Profile of the account in its export (`account.json`). Fields are picked
 * one by one: never the password hash, the two-factor secret and its last
 * step, nor the recovery codes.
 */
export default class AccountProfileTransformer extends BaseTransformer<User> {
  toObject(): AccountExportProfile {
    const user = this.resource
    return {
      id: user.id,
      email: user.email,
      email_verified_at: toIsoDateTimeOrNull(user.emailVerifiedAt),
      locale: user.locale,
      time_zone: user.timeZone,
      theme: user.theme ?? null,
      plan: user.plan,
      two_factor_enabled: user.isTwoFactorEnabled,
      onboarding_completed_at: toIsoDateTimeOrNull(user.onboardingCompletedAt),
      last_seen_version: user.lastSeenVersion ?? null,
      mcp_enabled: user.mcpEnabled,
      assistant_settings: user.assistantSettings ?? null,
      created_at: toIsoDateTime(user.createdAt),
    }
  }
}
