import { fakeMailer } from '#tests/utils/http'
import AuthLinkMail, { type AuthLinkKind } from '#mails/auth_link_mail'

/**
 * Returns the token carried by the last auth e-mail of the given kind.
 */
export function lastMailedToken(kind: AuthLinkKind): string {
  const sent = fakeMailer().mails.sent(
    (message) => message instanceof AuthLinkMail && message.kind === kind
  )
  const last = sent.at(-1) as AuthLinkMail | undefined
  if (!last) {
    throw new Error(`No "${kind}" e-mail was sent`)
  }
  return new URL(last.link).searchParams.get('token') ?? ''
}
