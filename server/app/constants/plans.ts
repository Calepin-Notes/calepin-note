import { maxAttachmentsBytesPerUser, type Plan } from '@calepin/shared'
import type { PlanEntitlements } from '#types/plans'

/**
 * Entitlements of each plan, read only through `PlanService`. Version 1
 * allows everything: the free plan keeps the limits the app always had
 * (MCP included, no token cap). A paid plan adds its row here once it
 * exists in `plans` (@calepin/shared).
 */
export const planCatalogue: Record<Plan, PlanEntitlements> = {
  free: {
    mcpAccess: true,
    maxAccessTokens: null,
    storageQuotaBytes: maxAttachmentsBytesPerUser,
    rateLimits: {
      /** Agents read and write in bursts; 2 requests a second on average. */
      mcpPerMinute: 120,
      /** A push every 2 s of typing plus retries leaves ample room. */
      syncPushPerMinute: 120,
      /** Generous: the first load of a large account pulls 1 000 changes per page. */
      syncPullPerMinute: 600,
      tokenCreationsPerHour: 30,
    },
  },
}
