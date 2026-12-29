import type User from '#models/user'
import AccountService from '#services/account_service'
import EmailChangeService from '#services/email_change_service'
import UserTokenService from '#services/user_token_service'
import type UserSessions from '#services/user_sessions'
import { fakeMailer } from '#tests/utils/http'
import { RecordingRealtime } from '#tests/utils/realtime'
import EmailChangeMail from '#mails/email_change_mail'

/** Records the users whose other sessions were asked to close. */
export class FakeUserSessions {
  signedOutOthers: string[] = []
  tagged: string[] = []
  untagged: string[] = []

  async tagCurrent(user: User): Promise<void> {
    this.tagged.push(user.id)
  }

  async untagCurrent(user: User): Promise<void> {
    this.untagged.push(user.id)
  }

  async signOutOthers(user: User): Promise<void> {
    this.signedOutOthers.push(user.id)
  }
}

/**
 * `AccountService` outside an HTTP request: real tokens and e-mail change,
 * fake sessions (they need the request's session store), signals recorded.
 */
export function makeAccountService(): {
  service: AccountService
  sessions: FakeUserSessions
  realtime: RecordingRealtime
} {
  const sessions = new FakeUserSessions()
  const emailChange = new EmailChangeService(new UserTokenService())
  const realtime = new RecordingRealtime()
  const service = new AccountService(emailChange, sessions as unknown as UserSessions, realtime)
  return { service, sessions, realtime }
}

/** Token of the last e-mail change link sent (functional tests). */
export function lastEmailChangeToken(): string {
  const last = fakeMailer()
    .mails.sent((message) => message instanceof EmailChangeMail)
    .at(-1) as EmailChangeMail | undefined
  if (!last) {
    throw new Error('No e-mail change link was sent')
  }
  return new URL(last.link).searchParams.get('token') ?? ''
}
