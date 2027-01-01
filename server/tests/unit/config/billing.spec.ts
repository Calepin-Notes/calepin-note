import { test } from '@japa/runner'
import { resolveBillingSettings } from '#config/billing'
import shieldConfig from '#config/shield'
import DisabledBillingGateway from '#billing/disabled_billing_gateway'
import StripeBillingGateway from '#billing/stripe_billing_gateway'
import { createBillingGateway } from '#providers/billing_provider'
import { BillingUnavailableError } from '#exceptions/billing_errors'
import { testBillingSettings } from '#tests/utils/billing'
import { errorOf } from '#tests/utils/two_factor'

const complete = {
  STRIPE_SECRET_KEY: 'sk_test_1',
  STRIPE_WEBHOOK_SECRET: 'whsec_1',
  STRIPE_PRICE_MONTHLY: 'price_m',
  STRIPE_PRICE_YEARLY: 'price_y',
}

test.group('Billing configuration', () => {
  test('reads the four variables', ({ assert }) => {
    assert.deepEqual(resolveBillingSettings(complete), {
      secretKey: 'sk_test_1',
      webhookSecret: 'whsec_1',
      prices: { month: 'price_m', year: 'price_y' },
    })
  })

  test('sells nothing without any of them', ({ assert }) => {
    const none = {
      STRIPE_SECRET_KEY: undefined,
      STRIPE_WEBHOOK_SECRET: '',
      STRIPE_PRICE_MONTHLY: undefined,
      STRIPE_PRICE_YEARLY: undefined,
    }

    assert.isNull(resolveBillingSettings(none))
  })

  test('refuses some without the others, naming those missing', ({ assert }) => {
    assert.throws(
      () => resolveBillingSettings({ ...complete, STRIPE_WEBHOOK_SECRET: undefined }),
      'Payments need every Stripe variable; missing: STRIPE_WEBHOOK_SECRET'
    )
  })

  test('the webhooks carry no CSRF token', ({ assert }) => {
    assert.include(shieldConfig.csrf.exceptRoutes, '/api/billing/webhooks')
  })
})

test.group('createBillingGateway', () => {
  test('is Stripe with its settings', ({ assert }) => {
    const gateway = createBillingGateway(testBillingSettings)

    assert.instanceOf(gateway, StripeBillingGateway)
    assert.isTrue(gateway.isAvailable)
  })

  test('refuses everything without settings', async ({ assert }) => {
    const gateway = createBillingGateway(null)

    assert.instanceOf(gateway, DisabledBillingGateway)
    assert.isFalse(gateway.isAvailable)
    assert.instanceOf(
      await errorOf(() => gateway.subscriptionsOf('cus_1')),
      BillingUnavailableError
    )
    assert.instanceOf(
      await errorOf(async () => gateway.readEvent('{}', '')),
      BillingUnavailableError
    )
  })
})
