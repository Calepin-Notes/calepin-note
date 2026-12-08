import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { expectedUserHeader } from '@calepin/shared'
import { matchesExpectedUser } from '#helpers/expected_user'
import { SessionUserMismatchError } from '#exceptions/sync_errors'

/**
 * Runs after `auth()` on the sync and revision routes: the request must
 * carry the id of the user its local data belongs to
 * (`expectedUserHeader`). When it is missing or differs from the session's
 * user, the request stops with 409 `E_SESSION_USER_MISMATCH`, so that a tab
 * still holding user A's data never syncs it into user B's account.
 */
export default class ExpectedUserMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    const user = ctx.auth.getUserOrFail()
    if (!matchesExpectedUser(ctx.request.header(expectedUserHeader), user.id)) {
      throw new SessionUserMismatchError()
    }
    return next()
  }
}
