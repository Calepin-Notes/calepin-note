import app from '@adonisjs/core/services/app'
import { type HttpContext, ExceptionHandler } from '@adonisjs/core/http'
import { errors as limiterErrors } from '@adonisjs/limiter'
import { errors as lucidErrors } from '@adonisjs/lucid'
import { errors as shieldErrors } from '@adonisjs/shield'
import { agentErrorCodes } from '#constants/agents'
import {
  accountDeletionErrorCodes,
  authErrorCodes,
  billingErrorCodes,
  noteErrorCodes,
  planErrorCodes,
  shareErrorCodes,
  syncErrorCodes,
  type ApiErrorBody,
  tokenErrorCodes,
  twoFactorErrorCodes,
} from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

const BAD_CSRF_TOKEN = 'E_BAD_CSRF_TOKEN'

export default class HttpExceptionHandler extends ExceptionHandler {
  protected debug = !app.inProduction

  /**
   * Expected errors: not reported to the logs.
   */
  protected ignoreCodes = [
    'E_ROUTE_NOT_FOUND',
    'E_ROW_NOT_FOUND',
    'E_VALIDATION_ERROR',
    'E_UNAUTHORIZED_ACCESS',
    BAD_CSRF_TOKEN,
    'E_TOO_MANY_REQUESTS',
    'E_REQUEST_ENTITY_TOO_LARGE',
    ...Object.values(authErrorCodes),
    ...Object.values(accountDeletionErrorCodes),
    ...Object.values(noteErrorCodes),
    ...Object.values(shareErrorCodes),
    ...Object.values(syncErrorCodes),
    ...Object.values(tokenErrorCodes),
    ...Object.values(agentErrorCodes),
    ...Object.values(twoFactorErrorCodes),
    ...Object.values(planErrorCodes),
    ...Object.values(billingErrorCodes),
  ]

  async handle(error: unknown, ctx: HttpContext) {
    if (error instanceof DomainException) {
      return ctx.response.status(error.status).send(this.domainBody(error, ctx))
    }
    if (error instanceof limiterErrors.E_TOO_MANY_REQUESTS) {
      const headers = error.getDefaultHeaders()
      Object.entries(headers).forEach(([name, value]) => ctx.response.header(name, value))
      return ctx.response.status(429).send(this.body(authErrorCodes.tooManyRequests, ctx))
    }
    if (error instanceof shieldErrors.E_BAD_CSRF_TOKEN) {
      // Shield redirects back, which suits HTML forms only: the SPA and the
      // desktop app need the code. The answer still carries a fresh
      // XSRF-TOKEN cookie, so the client can try again. Shield runs before
      // the i18n middleware: no translator yet on this request.
      const body: ApiErrorBody = { code: BAD_CSRF_TOKEN, message: error.message }
      return ctx.response.status(403).send(body)
    }
    if (error instanceof lucidErrors.E_ROW_NOT_FOUND) {
      return ctx.response.status(404).send({ message: 'Not found', code: 'E_ROW_NOT_FOUND' })
    }
    return super.handle(error, ctx)
  }

  async report(error: unknown, ctx: HttpContext) {
    return super.report(error, ctx)
  }

  private domainBody(error: DomainException, ctx: HttpContext): ApiErrorBody {
    const code = error.code ?? 'E_DOMAIN'
    return { ...error.details, code, message: ctx.i18n.t(`errors.${code}`, {}, error.message) }
  }

  private body(code: string, ctx: HttpContext): ApiErrorBody {
    return { code, message: ctx.i18n.t(`errors.${code}`) }
  }
}
