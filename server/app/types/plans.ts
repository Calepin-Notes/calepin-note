import type { DateTime } from 'luxon'
import type { Plan } from '@calepin/shared'

/** The plan fields of an account (`users.plan`, `users.plan_expires_at`…). */
export interface PlanHolder {
  plan: Plan
  planExpiresAt: DateTime | null
  /** Account created before the paid plan opened: no cap on its MCP tokens. */
  unlimitedAccessTokens: boolean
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

/** What a plan entitles an account to (SPEC §9). */
export interface PlanEntitlements {
  /** Whether the account may use the MCP server (and create tokens for it). */
  mcpAccess: boolean
  /** Most MCP tokens the account may hold at once; null means no cap. */
  maxAccessTokens: number | null
  /** Largest stored file, in bytes. */
  maxAttachmentBytes: number
  /** Total stored attachment bytes. */
  storageQuotaBytes: number
  /** Most revisions kept per note. */
  maxNoteRevisions: number
  rateLimits: PlanRateLimits
}
