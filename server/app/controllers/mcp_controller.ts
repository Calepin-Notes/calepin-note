import type { HttpContext } from '@adonisjs/core/http'
import { mcpHandler, callerKey } from '#mcp/mcp_handler'
import { toHeaders } from '#helpers/mcp_request'

/**
 * `/mcp` (SPEC §10): hands the request, already authenticated by
 * `McpAuthMiddleware`, to the web-standard MCP handler and writes its
 * answer back. GET and DELETE (2025 session operations) get the handler's
 * own 405: the server is stateless.
 */
export default class McpController {
  async handle(ctx: HttpContext) {
    const { request, response } = ctx
    const url = new URL(request.url(true), `${request.protocol()}://${request.host()}`)
    const raw = request.raw()
    const answer = await mcpHandler.fetch(
      new Request(url, {
        method: request.method(),
        headers: toHeaders(request.headers()),
        body: request.method() === 'POST' ? raw : undefined,
      }),
      {
        authInfo: {
          token: 'redacted',
          clientId: String(ctx.agentCaller!.tokenId),
          scopes: ctx.agentCaller!.canWrite ? ['read', 'read_write'] : ['read'],
          extra: { [callerKey]: ctx.agentCaller },
        },
        parsedBody: request.method() === 'POST' ? request.body() : undefined,
      }
    )
    answer.headers.forEach((value, key) => response.header(key, value))
    response.status(answer.status)
    return response.send(await answer.text())
  }
}
