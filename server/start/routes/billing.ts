import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import { throttleAccount } from '#start/limiter'

import { controllers } from '#generated/controllers'

/** Payment pages (SPEC §9), from the apps only: an MCP token never buys anything. */
router
  .group(() => {
    router.post('checkout', [controllers.Billing, 'checkout']).as('checkout')
    router.post('portal', [controllers.Billing, 'portal']).as('portal')
  })
  .prefix('/api/billing')
  .as('billing')
  .use([middleware.auth({ guards: ['web'] }), throttleAccount])

/**
 * Events of the payment provider: no session and no CSRF token
 * (`config/shield.ts`), each one carries a signature instead.
 */
router.post('/api/billing/webhooks', [controllers.BillingWebhooks, 'handle']).as('billing.webhooks')
