import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import { freePlan, type Plan } from '@calepin/shared'
import Clock from '#services/clock'
import { historyGraceDays, planCatalogue } from '#constants/plans'
import { effectivePlan } from '#helpers/plans'
import type { PlanEntitlements, PlanHolder, PlanRateLimits } from '#types/plans'

/**
 * The single answer to « is this account entitled to X? » (SPEC §9): MCP
 * access, number of MCP tokens, size and storage of the images, length of the
 * history and per-account rate limits.
 * Every check of an entitlement goes through here, never through a local
 * condition. A paid plan past `plan_expires_at` falls back to the free plan.
 */
@inject()
export default class PlanService {
  constructor(private clock: Clock) {}

  /** The plan that applies to the account, now unless another date is given. */
  planOf(holder: PlanHolder, at: DateTime = this.now()): Plan {
    return effectivePlan(holder, at, freePlan)
  }

  /** Everything the account's plan allows, now unless another date is given. */
  entitlementsOf(holder: PlanHolder, at?: DateTime): PlanEntitlements {
    return planCatalogue[this.planOf(holder, at)]
  }

  /** Whether the account may use the MCP server. */
  canUseMcp(holder: PlanHolder): boolean {
    return this.entitlementsOf(holder).mcpAccess
  }

  /**
   * Most MCP tokens the account may hold at once; null means no cap, as for
   * every account created before the paid plan opened.
   */
  maxAccessTokens(holder: PlanHolder): number | null {
    return holder.unlimitedAccessTokens ? null : this.entitlementsOf(holder).maxAccessTokens
  }

  /** Largest attachment the account may store, in bytes. */
  maxAttachmentBytes(holder: PlanHolder): number {
    return this.entitlementsOf(holder).maxAttachmentBytes
  }

  /** Total attachment bytes the account may store. */
  storageQuotaBytes(holder: PlanHolder): number {
    return this.entitlementsOf(holder).storageQuotaBytes
  }

  /**
   * Revisions kept per note. An account back on the free plan keeps those of
   * its paid plan for `historyGraceDays`: the plan of that many days ago
   * decides.
   */
  maxNoteRevisions(holder: PlanHolder): number {
    return this.entitlementsOf(holder, this.historyCutoff()).maxNoteRevisions
  }

  /** A paid plan that ended before this date no longer extends the history. */
  historyCutoff(): DateTime {
    return this.now().minus({ days: historyGraceDays })
  }

  /** Per-account rate limits (MCP, sync, token creation). */
  rateLimitsOf(holder: PlanHolder): PlanRateLimits {
    return this.entitlementsOf(holder).rateLimits
  }

  private now(): DateTime {
    return DateTime.fromSeconds(this.clock.now())
  }
}
