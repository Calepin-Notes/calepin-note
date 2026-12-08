import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'

/**
 * Rejects requests coming from an already signed-in session.
 */
export default class GuestMiddleware {
  async handle(ctx: HttpContext, next: NextFn) {
    if (await ctx.auth.use('web').check()) {
      return ctx.response.conflict({ message: 'Already signed in', code: 'E_ALREADY_SIGNED_IN' })
    }
    return next()
  }
}
