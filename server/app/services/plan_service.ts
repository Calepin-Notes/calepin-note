import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import { freePlan, type Plan } from '@calepin/shared'
import Clock from '#services/clock'
import { planCatalogue } from '#constants/plans'
import { effectivePlan } from '#helpers/plans'
import type { PlanEntitlements, PlanHolder, PlanRateLimits } from '#types/plans'

/**
 * The single answer to « is this account entitled to X? » (SPEC §9): MCP
 * access, number of MCP tokens, storage quota and per-account rate limits.
 * Every check of an entitlement goes through here, never through a local
 * condition. A paid plan past `plan_expires_at` falls back to the free plan.
 * Version 1 allows everything: the free plan keeps today's limits.
 */
@inject()
export default class PlanService {
  constructor(private clock: Clock) {}

  /** The plan that applies to the account now. */
  planOf(holder: PlanHolder): Plan {
    const now = DateTime.fromSeconds(this.clock.now())
    return effectivePlan(holder, now, freePlan)
  }

  /** Everything the account's current plan allows. */
  entitlementsOf(holder: PlanHolder): PlanEntitlements {
    return planCatalogue[this.planOf(holder)]
  }

  /** Whether the account may use the MCP server. */
  canUseMcp(holder: PlanHolder): boolean {
    return this.entitlementsOf(holder).mcpAccess
  }

  /** Most MCP tokens the account may hold at once; null means no cap. */
  maxAccessTokens(holder: PlanHolder): number | null {
    return this.entitlementsOf(holder).maxAccessTokens
  }

  /** Total attachment bytes the account may store. */
  storageQuotaBytes(holder: PlanHolder): number {
    return this.entitlementsOf(holder).storageQuotaBytes
  }

  /** Per-account rate limits (MCP, sync, token creation). */
  rateLimitsOf(holder: PlanHolder): PlanRateLimits {
    return this.entitlementsOf(holder).rateLimits
  }
}
