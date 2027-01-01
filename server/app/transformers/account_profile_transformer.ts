import type User from '#models/user'
import type { AccountExportProfile } from '@calepin/shared'
import { BaseTransformer } from '@adonisjs/core/transformers'
import { inject } from '@adonisjs/core'
import PlanService from '#services/plan_service'
import { toIsoDateTime, toIsoDateTimeOrNull } from '#helpers/iso_date_time'

/**
 * Profile of the account in its export (`account.json`). Fields are picked
 * one by one: never the password hash, the two-factor secret and its last
 * step, nor the recovery codes.
 */
export default class AccountProfileTransformer extends BaseTransformer<User> {
  @inject()
  toObject(plans: PlanService): AccountExportProfile {
    const user = this.resource
    return {
      id: user.id,
      email: user.email,
      email_verified_at: toIsoDateTimeOrNull(user.emailVerifiedAt),
      locale: user.locale,
      time_zone: user.timeZone,
      theme: user.theme ?? null,
      // As in the profile of the app: a paid plan past its expiry reads as the free one.
      plan: plans.planOf(user),
      two_factor_enabled: user.isTwoFactorEnabled,
      onboarding_completed_at: toIsoDateTimeOrNull(user.onboardingCompletedAt),
      last_seen_version: user.lastSeenVersion ?? null,
      mcp_enabled: user.mcpEnabled,
      assistant_settings: user.assistantSettings ?? null,
      created_at: toIsoDateTime(user.createdAt),
    }
  }
}
