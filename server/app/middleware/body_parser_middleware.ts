import app from '@adonisjs/core/services/app'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import CoreBodyParserMiddleware from '@adonisjs/core/bodyparser_middleware'
import bodyParserConfig, { largeJsonBody } from '#config/bodyparser'

/**
 * Parsers built once: the default configuration (JSON up to 1 MB) and the
 * same one with the larger JSON limit of the sync push.
 */
let parsers: { standard: CoreBodyParserMiddleware; large: CoreBodyParserMiddleware } | null = null

function buildParsers() {
  parsers ??= {
    standard: new CoreBodyParserMiddleware(bodyParserConfig, app.experimentalFlags),
    large: new CoreBodyParserMiddleware(
      { ...bodyParserConfig, json: { ...bodyParserConfig.json, limit: largeJsonBody.limit } },
      app.experimentalFlags
    ),
  }
  return parsers
}

/**
 * Replaces the core body parser in the router stack. The bodyparser has a
 * single global limit; this middleware runs it with the large JSON limit
 * on the routes listed in `largeJsonBody` only (the route is already
 * matched when router middleware run), so that any other route answers 413
 * beyond 1 MB, before buffering the body.
 */
export default class BodyParserMiddleware {
  handle(ctx: HttpContext, next: NextFn) {
    const { standard, large } = buildParsers()
    const routeName = ctx.route?.name
    const allowsLargeJson =
      Boolean(routeName) && largeJsonBody.routes.some((name) => name === routeName)
    return (allowsLargeJson ? large : standard).handle(ctx, next)
  }
}
