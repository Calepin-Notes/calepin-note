import { isDeepStrictEqual } from 'node:util'
import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import hash from '@adonisjs/core/services/hash'
import limiter from '@adonisjs/limiter/services/main'
import db from '@adonisjs/lucid/services/db'
import User from '#models/user'
import { latestAppVersion, mergeAssistantSettings, type UpdateAccountInput } from '@calepin/shared'
import RealtimeService from '#services/realtime_service'
import EmailChangeService from '#services/email_change_service'
import UserSessions from '#services/user_sessions'
import { WrongPasswordError } from '#exceptions/auth_errors'

/** Wrong current passwords an account may send before being blocked. */
export const currentPasswordAttempts = { requests: 5, window: '20 minutes' } as const

/**
 * The signed-in user's own account (SPEC §9): time zone (phase 7), color
 * theme and first-launch assistant (SPEC §8.9), language, e-mail address
 * and password (phase 13).
 */
@inject()
export default class AccountService {
  constructor(
    private emailChange: EmailChangeService,
    private sessions: UserSessions,
    private realtime: RealtimeService
  ) {}

  /**
   * Applies the fields given (already validated), leaving the others:
   * the IANA time zone, used to render template dates on the MCP server;
   * the color theme and the language, shared by the user's devices (the
   * e-mails use the language too); the marks, set once and never moved,
   * that the theme step was shown and that the first-launch assistant was
   * finished or skipped; the last version whose news were seen, which
   * never goes back; the switch of the MCP access; the provider and
   * models of the AI assistant. A new e-mail address or password needs the current password; every check runs before anything is
   * written. A new address is only asked for (a link goes to it); a new
   * password closes the account's other sessions. A new color theme, MCP
   * switch or assistant setting is signalled to the user's open apps, `origin` naming the tab
   * that asked for it.
   */
  async update(user: User, input: UpdateAccountInput, origin?: string): Promise<User> {
    if (input.email !== undefined || input.password !== undefined) {
      await this.assertCurrentPassword(user, input.currentPassword ?? '')
    }
    const newEmail =
      input.email === undefined ? null : await this.emailChange.prepare(user, input.email)

    const newTheme = input.theme !== undefined && input.theme !== user.theme
    const newMcpAccess = input.mcpEnabled !== undefined && input.mcpEnabled !== user.mcpEnabled
    if (input.password !== undefined) user.password = input.password
    const newAssistant = await this.save(user, input)
    if (newTheme || newMcpAccess || newAssistant) {
      this.realtime.notify(user.id, { type: 'account_changed', ...(origin && { origin }) })
    }

    if (newEmail !== null) await this.emailChange.request(user, newEmail)
    if (input.password !== undefined) await this.sessions.signOutOthers(user)
    return user
  }

  /**
   * Records the changes. Those of the assistant's settings are merged field
   * by field into the stored ones, the account locked: two devices changing
   * different fields at once both keep theirs. Returns whether they changed.
   */
  private async save(user: User, input: UpdateAccountInput): Promise<boolean> {
    this.applyPreferences(user, input)
    const change = input.assistantSettings
    if (change === undefined) {
      await user.save()
      return false
    }
    return db.transaction(async (trx) => {
      const stored = await User.query({ client: trx })
        .where('id', user.id)
        .forUpdate()
        .firstOrFail()
      const merged = mergeAssistantSettings(stored.assistantSettings, change)
      const changed = !isDeepStrictEqual(merged, stored.assistantSettings)
      // Through the row just read: `user` may hold older settings, and save nothing.
      await stored.merge({ assistantSettings: merged }).save()
      await user.merge({ assistantSettings: merged }).useTransaction(trx).save()
      return changed
    })
  }

  private applyPreferences(user: User, input: UpdateAccountInput): void {
    if (input.timeZone !== undefined) user.timeZone = input.timeZone
    if (input.theme !== undefined) user.theme = input.theme
    if (input.locale !== undefined) user.locale = input.locale
    if (input.mcpEnabled !== undefined) user.mcpEnabled = input.mcpEnabled
    if (input.themeStepSeen) user.themeStepSeenAt ??= DateTime.now()
    if (input.onboardingCompleted) user.onboardingCompletedAt ??= DateTime.now()
    if (input.lastSeenVersion !== undefined) {
      user.lastSeenVersion = latestAppVersion(user.lastSeenVersion ?? null, input.lastSeenVersion)
    }
  }

  /**
   * Checks the current password; wrong ones are counted per account (a
   * stolen session cannot guess it), `E_TOO_MANY_REQUESTS` beyond the limit.
   */
  private async assertCurrentPassword(user: User, password: string): Promise<void> {
    const attempts = limiter.use({
      requests: currentPasswordAttempts.requests,
      duration: currentPasswordAttempts.window,
      blockDuration: currentPasswordAttempts.window,
    })
    const [error] = await attempts.penalize(`account_password:${user.id}`, async () => {
      if (!(await hash.verify(user.password, password))) throw new WrongPasswordError()
    })
    if (error) throw error
  }
}
