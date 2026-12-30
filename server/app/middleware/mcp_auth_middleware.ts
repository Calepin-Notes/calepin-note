import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { canWrite } from '#helpers/access_tokens'
import { isAllowedMcpOrigin } from '#helpers/mcp_request'
import PlanService from '#services/plan_service'
import { McpDisabledError } from '#exceptions/agent_errors'
import { PlanMcpNotIncludedError } from '#exceptions/plan_errors'
import type { AgentCaller } from '#types/agents'

/**
 * Front door of `POST /mcp` (SPEC §10): the MCP handler trusts its caller,
 * so this middleware checks everything first.
 *
 * - a browser request from another site (`Origin` header) is refused (403);
 * - the `Authorization: Bearer` token must be valid (401 with a
 *   `WWW-Authenticate` challenge otherwise, the hook for OAuth later);
 * - the account's plan must include the MCP server (`PlanService`, 403),
 *   whatever its switch says;
 * - the account's MCP switch must be on (SPEC §8.7, 403);
 * - the resolved caller (user, token, ability) is stored on the context.
 */
@inject()
export default class McpAuthMiddleware {
  constructor(private plans: PlanService) {}

  async handle(ctx: HttpContext, next: NextFn) {
    if (!isAllowedMcpOrigin(ctx.request.header('origin'), ctx.request.header('host'))) {
      return ctx.response.forbidden({ message: 'Origin not allowed', code: 'E_ORIGIN_NOT_ALLOWED' })
    }
    const guard = ctx.auth.use('api')
    if (!(await guard.check())) {
      ctx.response.header('WWW-Authenticate', 'Bearer realm="mcp"')
      return ctx.response.unauthorized({
        message: 'Invalid or missing token',
        code: 'E_UNAUTHORIZED_ACCESS',
      })
    }
    const user = guard.getUserOrFail()
    if (!this.plans.canUseMcp(user)) {
      throw new PlanMcpNotIncludedError()
    }
    if (!user.mcpEnabled) {
      throw new McpDisabledError()
    }
    const token = user.currentAccessToken!
    const caller: AgentCaller = {
      user,
      tokenId: Number(token.identifier),
      tokenName: token.name ?? '',
      canWrite: canWrite(token.abilities),
    }
    ctx.agentCaller = caller
    return next()
  }
}

declare module '@adonisjs/core/http' {
  interface HttpContext {
    agentCaller?: AgentCaller
  }
}
