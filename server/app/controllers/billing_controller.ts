import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import type { BillingPageResponse } from '@calepin/shared'
import SubscriptionService from '#billing/subscription_service'
import { billingCheckoutValidator } from '#validators/billing'

/**
 * Pages of the payment provider for the signed-in user (SPEC §9): the
 * checkout of the paid plan, and the portal to manage it.
 */
@inject()
export default class BillingController {
  constructor(private subscriptions: SubscriptionService) {}

  async checkout({ auth, request, serialize }: HttpContext) {
    const { interval } = await request.validateUsing(billingCheckoutValidator)
    const url = await this.subscriptions.openCheckout(auth.getUserOrFail(), interval)
    return serialize.withoutWrapping<BillingPageResponse>({ url })
  }

  async portal({ auth, serialize }: HttpContext) {
    const url = await this.subscriptions.openPortal(auth.getUserOrFail())
    return serialize.withoutWrapping<BillingPageResponse>({ url })
  }
}
