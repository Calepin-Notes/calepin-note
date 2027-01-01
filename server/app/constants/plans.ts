import {
  maxAttachmentBytes,
  maxAttachmentsBytesPerUser,
  maxNoteRevisions,
  maxProAttachmentBytes,
  type Plan,
} from '@calepin/shared'
import type { PlanEntitlements, PlanRateLimits } from '#types/plans'

/** Protection against abuse rather than a selling point: the same for every plan. */
const rateLimits: PlanRateLimits = {
  /** Agents read and write in bursts; 2 requests a second on average. */
  mcpPerMinute: 120,
  /** A push every 2 s of typing plus retries leaves ample room. */
  syncPushPerMinute: 120,
  /** Generous: the first load of a large account pulls 1 000 changes per page. */
  syncPullPerMinute: 600,
  tokenCreationsPerHour: 30,
}

/** Entitlements of each plan (SPEC §9), read only through `PlanService`. */
export const planCatalogue: Record<Plan, PlanEntitlements> = {
  free: {
    mcpAccess: true,
    maxAccessTokens: 2,
    maxAttachmentBytes,
    storageQuotaBytes: maxAttachmentsBytesPerUser,
    maxNoteRevisions,
    rateLimits,
  },
  pro: {
    mcpAccess: true,
    maxAccessTokens: null,
    maxAttachmentBytes: maxProAttachmentBytes,
    storageQuotaBytes: 2 * 1024 * 1024 * 1024,
    maxNoteRevisions: 500,
    rateLimits,
  },
}

/** Days an account back on the free plan keeps the history of its paid plan. */
export const historyGraceDays = 30
