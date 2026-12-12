import type { DateTime } from 'luxon'
import type { Plan } from '@calepin/shared'

/** The plan fields of an account (`users.plan`, `users.plan_expires_at`). */
export interface PlanHolder {
  plan: Plan
  planExpiresAt: DateTime | null
}

/** Per-account rate limits of a plan. Per-IP limits do not depend on the plan. */
export interface PlanRateLimits {
  /** `POST /mcp` requests per minute. */
  mcpPerMinute: number
  /** `POST /api/sync/push` requests per minute. */
  syncPushPerMinute: number
  /** `GET /api/sync/pull` requests per minute (a first load pulls page after page). */
  syncPullPerMinute: number
  /** MCP token creations per hour. */
  tokenCreationsPerHour: number
}

/** What a plan entitles an account to (SPEC §9, « Préparation à l'offre payante »). */
export interface PlanEntitlements {
  /** Whether the account may use the MCP server (and create tokens for it). */
  mcpAccess: boolean
  /** Most MCP tokens the account may hold at once; null means no cap. */
  maxAccessTokens: number | null
  /** Total stored attachment bytes. */
  storageQuotaBytes: number
  rateLimits: PlanRateLimits
}
