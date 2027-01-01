import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import BillingGateway from '#billing/billing_gateway'
import SubscriptionService from '#billing/subscription_service'

/**
 * `POST /api/billing/webhooks`: events of the payment provider. The
 * signature, checked on the raw body, is the only proof of the sender. Any
 * answer but a 2xx makes the provider send the event again.
 */
@inject()
export default class BillingWebhooksController {
  constructor(
    private gateway: BillingGateway,
    private subscriptions: SubscriptionService
  ) {}

  async handle({ request, response }: HttpContext) {
    const signature = request.header('stripe-signature', '')!
    const event = this.gateway.readEvent(request.raw() ?? '', signature)
    await this.subscriptions.handleEvent(event)
    return response.noContent()
  }
}
