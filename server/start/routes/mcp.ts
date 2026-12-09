import router from '@adonisjs/core/services/router'
import { mcpPath } from '@calepin/shared'
import { middleware } from '#start/kernel'
import { throttleMcp, throttleMcpIp } from '#start/limiter'

import { controllers } from '#generated/controllers'

/**
 * MCP server (SPEC §10): Streamable HTTP, stateless, Bearer token only.
 * Limited per IP before the token is checked, then per account. The POST
 * route name allows a large JSON body (`#config/bodyparser`).
 */
router
  .post(mcpPath, [controllers.Mcp, 'handle'])
  .as('mcp.handle')
  .use([throttleMcpIp, middleware.mcpAuth(), throttleMcp])

router
  .route(mcpPath, ['GET', 'DELETE'], [controllers.Mcp, 'handle'])
  .as('mcp.sessions')
  .use([throttleMcpIp, middleware.mcpAuth()])
