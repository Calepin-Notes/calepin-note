import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { mcpPath } from '@calepin/shared'

/**
 * Makes every error answer JSON. `/mcp` keeps the client's `Accept`
 * header: the MCP transport requires it to list both JSON and SSE.
 */
export default class ForceJsonResponseMiddleware {
  handle(ctx: HttpContext, next: NextFn) {
    if (ctx.request.url() !== mcpPath) {
      ctx.request.request.headers.accept = 'application/json'
    }
    return next()
  }
}
