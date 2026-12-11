import { DateTime } from 'luxon'
import type User from '#models/user'
import type { UpdateAccountInput } from '@calepin/shared'

/**
 * The signed-in user's own account: time zone (phase 7), color theme and
 * first-launch assistant (SPEC §8.9). The rest of the account settings comes in phase 13.
 */
export default class AccountService {
  /**
   * Applies the fields given (already validated), leaving the others:
   * the IANA time zone, used to render template dates on the MCP server;
   * the color theme, shared by the user's devices; the mark that the
   * theme step of the first entry was shown; and the mark that the
   * first-launch assistant was finished or skipped. Both marks are set
   * once and never moved.
   */
  async update(user: User, input: UpdateAccountInput): Promise<User> {
    if (input.timeZone !== undefined) user.timeZone = input.timeZone
    if (input.theme !== undefined) user.theme = input.theme
    if (input.themeStepSeen) user.themeStepSeenAt ??= DateTime.now()
    if (input.onboardingCompleted) user.onboardingCompletedAt ??= DateTime.now()
    await user.save()
    return user
  }
}
