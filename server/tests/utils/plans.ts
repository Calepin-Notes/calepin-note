import app from '@adonisjs/core/services/app'
import { planCatalogue } from '#constants/plans'
import Clock from '#services/clock'
import PlanService from '#services/plan_service'
import type { PlanEntitlements, PlanHolder, PlanRateLimits } from '#types/plans'

/** Entitlements to change from the free plan; the rest keeps its free value. */
export interface PlanOverrides extends Partial<Omit<PlanEntitlements, 'rateLimits'>> {
  rateLimits?: Partial<PlanRateLimits>
}

/** A `PlanService` that grants every account the same, given entitlements. */
class FixedPlanService extends PlanService {
  constructor(
    clock: Clock,
    private entitlements: PlanEntitlements
  ) {
    super(clock)
  }

  entitlementsOf(_holder: PlanHolder): PlanEntitlements {
    return this.entitlements
  }

  /** The cap given by the test, whatever the account keeps from before the paid plan. */
  maxAccessTokens(_holder: PlanHolder): number | null {
    return this.entitlements.maxAccessTokens
  }
}

/**
 * Swaps `PlanService` for one granting the free plan with `overrides`, as a
 * paid or restricted plan would. The HTTP handlers of functional tests run
 * in the same process and see it too. Returns the restore function (give
 * it to `cleanup`).
 */
export function usePlanEntitlements(overrides: PlanOverrides): () => void {
  const free = planCatalogue.free
  const entitlements: PlanEntitlements = {
    ...free,
    maxAccessTokens: null,
    ...overrides,
    rateLimits: { ...free.rateLimits, ...overrides.rateLimits },
  }
  app.container.swap(
    PlanService,
    async (resolver) => new FixedPlanService(await resolver.make(Clock), entitlements)
  )
  return () => app.container.restore(PlanService)
}
