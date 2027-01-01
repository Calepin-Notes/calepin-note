import { test } from '@japa/runner'
import Stripe from 'stripe'
import StripeBillingGateway from '#billing/stripe_billing_gateway'
import { BillingProviderError, InvalidWebhookSignatureError } from '#exceptions/billing_errors'
import { signedEvent, testBillingSettings } from '#tests/utils/billing'
import { errorOf } from '#tests/utils/two_factor'

interface SentRequest {
  method: string
  path: string
  params: Record<string, string>
  idempotencyKey: string | null
}

/** The gateway over Stripe's own client, whose requests stop at `answers` (by method and path). */
function gatewayAnswering(answers: Record<string, unknown>, status = 200) {
  const sent: SentRequest[] = []
  const answer = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const method = init?.method ?? 'GET'
    const params = method === 'GET' ? url.searchParams : new URLSearchParams(String(init?.body))
    sent.push({
      method,
      path: url.pathname,
      params: Object.fromEntries(params),
      idempotencyKey: new Headers(init?.headers).get('idempotency-key'),
    })
    return Response.json(answers[`${method} ${url.pathname}`] ?? {}, { status })
  }
  const stripe = new Stripe(testBillingSettings.secretKey, {
    httpClient: Stripe.createFetchHttpClient(answer as typeof fetch),
    maxNetworkRetries: 0,
  })
  return { gateway: new StripeBillingGateway(stripe, testBillingSettings), sent }
}

function listOf(...data: unknown[]) {
  return { object: 'list', data, has_more: false }
}

const start = 1_800_000_000
const end = start + 30 * 86_400

function stripeSubscription(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sub_1',
    status: 'active',
    cancel_at: null,
    cancel_at_period_end: false,
    ended_at: null,
    latest_invoice: 'in_1',
    items: listOf({ id: 'si_1', current_period_start: start, current_period_end: end }),
    ...overrides,
  }
}

async function readSubscription(overrides: Record<string, unknown>) {
  const { gateway } = gatewayAnswering({
    'GET /v1/subscriptions': listOf(stripeSubscription(overrides)),
  })
  const [subscription] = await gateway.subscriptionsOf('cus_1')
  return subscription
}

test.group('StripeBillingGateway: customers', () => {
  test('creates a customer tied to the account, once', async ({ assert }) => {
    const { gateway, sent } = gatewayAnswering({ 'POST /v1/customers': { id: 'cus_1' } })

    const id = await gateway.createCustomer({ userId: 'u1', email: 'a@example.test' })

    assert.equal(id, 'cus_1')
    assert.deepEqual(sent[0]!.params, { 'email': 'a@example.test', 'metadata[user_id]': 'u1' })
    assert.equal(sent[0]!.idempotencyKey, 'customer:u1:a@example.test')
  })

  test('updates the address of a customer', async ({ assert }) => {
    const { gateway, sent } = gatewayAnswering({ 'POST /v1/customers/cus_1': { id: 'cus_1' } })

    await gateway.updateEmail('cus_1', 'new@example.test')

    assert.equal(sent[0]!.path, '/v1/customers/cus_1')
    assert.deepEqual(sent[0]!.params, { email: 'new@example.test' })
  })
})

test.group('StripeBillingGateway: pages', () => {
  const request = {
    customerId: 'cus_1',
    interval: 'year',
    locale: 'fr',
    successUrl: 'https://app.example.test/ok',
    cancelUrl: 'https://app.example.test/back',
  } as const

  test('opens a checkout of the yearly price, with Stripe as the seller', async ({ assert }) => {
    const { gateway, sent } = gatewayAnswering({
      'GET /v1/checkout/sessions': listOf(),
      'POST /v1/checkout/sessions': { id: 'cs_2', url: 'https://checkout.stripe.com/c/2' },
    })

    const url = await gateway.openCheckout(request)

    assert.equal(url, 'https://checkout.stripe.com/c/2')
    assert.deepEqual(sent.at(-1)!.params, {
      'mode': 'subscription',
      'managed_payments[enabled]': 'true',
      'customer': 'cus_1',
      'line_items[0][price]': 'price_year',
      'line_items[0][quantity]': '1',
      'locale': 'fr',
      'success_url': 'https://app.example.test/ok',
      'cancel_url': 'https://app.example.test/back',
    })
  })

  test('closes the checkouts left open first', async ({ assert }) => {
    const { gateway, sent } = gatewayAnswering({
      'GET /v1/checkout/sessions': listOf({ id: 'cs_1' }),
      'POST /v1/checkout/sessions': { id: 'cs_2', url: 'https://checkout.stripe.com/c/2' },
    })

    await gateway.openCheckout(request)

    assert.deepEqual(
      sent.map(({ method, path }) => `${method} ${path}`),
      [
        'GET /v1/checkout/sessions',
        'POST /v1/checkout/sessions/cs_1/expire',
        'POST /v1/checkout/sessions',
      ]
    )
    assert.deepInclude(sent[0]!.params, { customer: 'cus_1', status: 'open' })
  })

  test('opens the portal of the customer', async ({ assert }) => {
    const { gateway, sent } = gatewayAnswering({
      'POST /v1/billing_portal/sessions': { url: 'https://billing.stripe.com/p/1' },
    })

    const url = await gateway.openPortal({
      customerId: 'cus_1',
      locale: null,
      returnUrl: 'https://app.example.test/back',
    })

    assert.equal(url, 'https://billing.stripe.com/p/1')
    assert.deepEqual(sent[0]!.params, {
      customer: 'cus_1',
      locale: 'auto',
      return_url: 'https://app.example.test/back',
    })
  })
})

test.group('StripeBillingGateway: subscriptions', () => {
  test('reads the period of the item and the latest invoice', async ({ assert }) => {
    const subscription = await readSubscription({})

    assert.equal(subscription!.state, 'active')
    assert.equal(subscription!.periodStart.toUnixInteger(), start)
    assert.equal(subscription!.periodEnd.toUnixInteger(), end)
    assert.isNull(subscription!.endsAt)
    assert.isNull(subscription!.endedAt)
    assert.equal(subscription!.latestInvoiceId, 'in_1')
  })

  test('asks for the ended ones too', async ({ assert }) => {
    const { gateway, sent } = gatewayAnswering({ 'GET /v1/subscriptions': listOf() })

    assert.deepEqual(await gateway.subscriptionsOf('cus_1'), [])
    assert.deepInclude(sent[0]!.params, { customer: 'cus_1', status: 'all' })
  })

  const states = {
    incomplete: 'pending',
    trialing: 'active',
    active: 'active',
    past_due: 'late',
    unpaid: 'suspended',
    paused: 'suspended',
    canceled: 'ended',
    a_status_of_the_future: 'suspended',
  }
  for (const [status, state] of Object.entries(states)) {
    test(`a subscription ${status} is ${state}`, async ({ assert }) => {
      const subscription = await readSubscription({ status })

      assert.equal(subscription!.state, state)
    })
  }

  test('leaves out one whose first payment expired', async ({ assert }) => {
    assert.isUndefined(await readSubscription({ status: 'incomplete_expired' }))
  })

  test('reads an end set for the end of the period', async ({ assert }) => {
    const subscription = await readSubscription({ cancel_at_period_end: true })

    assert.equal(subscription!.endsAt!.toUnixInteger(), end)
  })

  test('reads an end set for a date, and the date it ended', async ({ assert }) => {
    const subscription = await readSubscription({ cancel_at: start + 60, ended_at: start + 90 })

    assert.equal(subscription!.endsAt!.toUnixInteger(), start + 60)
    assert.equal(subscription!.endedAt!.toUnixInteger(), start + 90)
  })

  test('stops the renewal, or ends at once', async ({ assert }) => {
    const { gateway, sent } = gatewayAnswering({})

    await gateway.cancelAtPeriodEnd('sub_1')
    await gateway.cancelNow('sub_2')

    assert.deepInclude(sent[0]!, {
      method: 'POST',
      path: '/v1/subscriptions/sub_1',
      params: { cancel_at_period_end: 'true' },
    })
    assert.deepInclude(sent[1]!, { method: 'DELETE', path: '/v1/subscriptions/sub_2' })
  })

  test('finds the invoice of a payment', async ({ assert }) => {
    const { gateway, sent } = gatewayAnswering({
      'GET /v1/invoice_payments': listOf({ id: 'inpay_1', invoice: 'in_7' }),
    })

    assert.equal(await gateway.invoiceOfPayment('pi_1'), 'in_7')
    assert.deepInclude(sent[0]!.params, {
      'payment[type]': 'payment_intent',
      'payment[payment_intent]': 'pi_1',
    })
  })

  test('a payment without an invoice has none', async ({ assert }) => {
    const { gateway } = gatewayAnswering({ 'GET /v1/invoice_payments': listOf() })

    assert.isNull(await gateway.invoiceOfPayment('pi_1'))
  })

  test('a refusal of Stripe is a BillingProviderError', async ({ assert }) => {
    const { gateway } = gatewayAnswering(
      { 'GET /v1/subscriptions': { error: { type: 'invalid_request_error', message: 'no' } } },
      400
    )

    const error = await errorOf(() => gateway.subscriptionsOf('cus_1'))

    assert.instanceOf(error, BillingProviderError)
    assert.instanceOf((error as Error).cause, Stripe.errors.StripeError)
  })
})

test.group('StripeBillingGateway.readEvent', () => {
  function read(type: string, object: Record<string, unknown>) {
    const { payload, signature } = signedEvent({ id: 'evt_1', type, object })
    return gatewayAnswering({}).gateway.readEvent(payload, signature)
  }

  for (const type of [
    'checkout.session.completed',
    'customer.subscription.created',
    'customer.subscription.updated',
    'customer.subscription.deleted',
  ]) {
    test(`${type} names its customer`, ({ assert }) => {
      assert.deepEqual(read(type, { customer: 'cus_1' }), {
        id: 'evt_1',
        type,
        customerId: 'cus_1',
        refundedPaymentId: null,
      })
    })
  }

  test('a refund in full names its payment', ({ assert }) => {
    const charge = { customer: 'cus_1', refunded: true, payment_intent: 'pi_1' }

    const event = read('charge.refunded', charge)

    assert.equal(event.customerId, 'cus_1')
    assert.equal(event.refundedPaymentId, 'pi_1')
  })

  test('a partial refund and any other event are about nobody', ({ assert }) => {
    const partial = { customer: 'cus_1', refunded: false, payment_intent: 'pi_1' }

    assert.isNull(read('charge.refunded', partial).customerId)
    assert.isNull(read('invoice.finalized', { customer: 'cus_1' }).customerId)
  })

  test('refuses a wrong, old or missing signature and a changed body', async ({ assert }) => {
    const { gateway } = gatewayAnswering({})
    const event = { id: 'evt_1', type: 'customer.subscription.updated', object: {} }
    const valid = signedEvent(event)
    const anHourAgo = Math.floor(Date.now() / 1000) - 3600

    const attempts: Array<[string, string]> = [
      [valid.payload, signedEvent(event, { secret: 'whsec_other' }).signature],
      [valid.payload, signedEvent(event, { timestamp: anHourAgo }).signature],
      [valid.payload, ''],
      [JSON.stringify(JSON.parse(valid.payload)), valid.signature],
    ]

    for (const [payload, signature] of attempts) {
      const error = await errorOf(async () => gateway.readEvent(payload, signature))
      assert.instanceOf(error, InvalidWebhookSignatureError)
    }
  })
})
