import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import db from '@adonisjs/lucid/services/db'
import { billingErrorCodes } from '@calepin/shared'
import { BillingCustomerFactory } from '#database/factories/billing_customer_factory'
import { UserFactory } from '#database/factories/user_factory'
import { signedEvent, subscriptionOf, useFakeBilling } from '#tests/utils/billing'
import { createAgentToken } from '#tests/utils/agents'
import { setupHttpGroup } from '#tests/utils/http'

const checkoutPath = '/api/billing/checkout'
const portalPath = '/api/billing/portal'
const webhookPath = '/api/billing/webhooks'

test.group('Billing: checkout', (group) => {
  setupHttpGroup(group)
  const billing = useFakeBilling(group)

  test('answers the address of the payment page', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client.post(checkoutPath).json({ interval: 'year' }).loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body() as unknown, { url: 'https://checkout.example.test/session' })
    assert.equal(billing.gateway.checkouts[0]!.interval, 'year')
  })

  test('refuses an unknown interval and creates nothing', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .post(checkoutPath)
      .json({ interval: 'week' } as never)
      .loginAs(user)

    response.assertStatus(422)
    assert.lengthOf(billing.gateway.customers, 0)
    assert.lengthOf(await db.from('billing_customers'), 0)
  })

  test('refuses a visitor and an MCP token', async ({ client }) => {
    const user = await UserFactory.create()
    const agent = await createAgentToken(user, { name: 'agent' })

    const visitor = await client.post(checkoutPath).json({ interval: 'month' })
    const token = await client
      .post(checkoutPath)
      .json({ interval: 'month' })
      .header('authorization', `Bearer ${agent.secret}`)

    visitor.assertStatus(401)
    token.assertStatus(401)
  })

  test('answers 409 to an account already subscribed', async ({ client }) => {
    const user = await UserFactory.create()
    await BillingCustomerFactory.merge({ userId: user.id, customerId: 'cus_1' }).create()
    billing.gateway.subscriptions.set('cus_1', [subscriptionOf()])

    const response = await client.post(checkoutPath).json({ interval: 'month' }).loginAs(user)

    response.assertStatus(409)
    response.assertBodyContains({ code: billingErrorCodes.alreadySubscribed })
  })

  test('answers 503 where nothing is sold, 502 when the provider is down', async ({ client }) => {
    const user = await UserFactory.create()

    billing.gateway.isDown = true
    const down = await client.post(checkoutPath).json({ interval: 'month' }).loginAs(user)
    billing.gateway.isAvailable = false
    const closed = await client.post(checkoutPath).json({ interval: 'month' }).loginAs(user)

    down.assertStatus(502)
    down.assertBodyContains({ code: billingErrorCodes.providerFailed })
    closed.assertStatus(503)
    closed.assertBodyContains({ code: billingErrorCodes.unavailable })
  })
})

test.group('Billing: portal', (group) => {
  setupHttpGroup(group)
  const billing = useFakeBilling(group)

  test("answers the address of the account's own portal", async ({ client, assert }) => {
    const user = await UserFactory.create()
    await BillingCustomerFactory.merge({ userId: user.id, customerId: 'cus_1' }).create()

    const response = await client.post(portalPath).loginAs(user)

    response.assertStatus(200)
    assert.deepEqual(response.body() as unknown, { url: 'https://portal.example.test/session' })
    assert.equal(billing.gateway.portals[0]!.customerId, 'cus_1')
  })

  test('answers 404 to an account without one, even if another has one', async ({ client }) => {
    await BillingCustomerFactory.create()
    const user = await UserFactory.create()

    const response = await client.post(portalPath).loginAs(user)

    response.assertStatus(404)
    response.assertBodyContains({ code: billingErrorCodes.noCustomer })
  })

  test('refuses a visitor', async ({ client }) => {
    const response = await client.post(portalPath)

    response.assertStatus(401)
  })
})

test.group('Billing: webhooks', (group) => {
  setupHttpGroup(group)
  const billing = useFakeBilling(group)

  const event = {
    id: 'evt_1',
    type: 'customer.subscription.updated',
    object: { id: 'sub_1', customer: 'cus_1' },
  }

  /** Sends the bytes as they are: a body written again would break the signature. */
  function send(client: ApiClient, payload: string, signature: string) {
    return client
      .post(webhookPath)
      .header('stripe-signature', signature)
      .type('application/json')
      .json(payload as never)
  }

  test('a signed event gives the paid plan, without a session', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await BillingCustomerFactory.merge({ userId: user.id, customerId: 'cus_1' }).create()
    billing.gateway.subscriptions.set('cus_1', [subscriptionOf()])
    const { payload, signature } = signedEvent(event)

    const first = await send(client, payload, signature)
    const again = await send(client, payload, signature)

    first.assertStatus(204)
    again.assertStatus(204)
    await user.refresh()
    assert.equal(user.plan, 'pro')
    assert.lengthOf(await db.from('billing_events'), 1)
  })

  test('refuses a wrong signature and keeps nothing', async ({ client, assert }) => {
    const { payload, signature } = signedEvent(event, { secret: 'whsec_other' })

    const wrong = await send(client, payload, signature)
    const missing = await client.post(webhookPath).json({ id: 'evt_1' } as never)

    wrong.assertStatus(400)
    wrong.assertBodyContains({ code: billingErrorCodes.invalidSignature })
    missing.assertStatus(400)
    assert.lengthOf(await db.from('billing_events'), 0)
  })

  test('asks for the event again when the provider is down', async ({ client, assert }) => {
    await BillingCustomerFactory.merge({ customerId: 'cus_1' }).create()
    billing.gateway.isDown = true
    const { payload, signature } = signedEvent(event)

    const response = await send(client, payload, signature)

    response.assertStatus(502)
    assert.lengthOf(await db.from('billing_events'), 0)
  })
})
