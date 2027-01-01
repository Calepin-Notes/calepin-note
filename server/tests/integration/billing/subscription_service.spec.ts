import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import type User from '#models/user'
import SubscriptionService from '#billing/subscription_service'
import {
  billingEventRetentionDays,
  failedPaymentGraceDays,
  renewalMarginDays,
} from '#constants/billing'
import {
  AlreadySubscribedError,
  BillingProviderError,
  BillingUnavailableError,
  NoBillingCustomerError,
} from '#exceptions/billing_errors'
import { BillingCustomerFactory } from '#database/factories/billing_customer_factory'
import { UserFactory } from '#database/factories/user_factory'
import type { BillingEvent, BillingSubscription } from '#types/billing'
import { nowInSeconds, subscriptionOf, useFakeBilling } from '#tests/utils/billing'
import { truncateDb } from '#tests/utils/db'
import { errorOf } from '#tests/utils/two_factor'

/** The service opens its own transactions, some at once: the tables are emptied instead. */
type TestGroup = Parameters<Parameters<typeof test.group>[1]>[0]
function setupGroup(group: TestGroup) {
  group.each.setup(() => truncateDb())
  return useFakeBilling(group)
}

function service(): Promise<SubscriptionService> {
  return app.container.make(SubscriptionService)
}

function eventOf(overrides: Partial<BillingEvent> = {}): BillingEvent {
  return {
    id: 'evt_1',
    type: 'customer.subscription.updated',
    customerId: 'cus_1',
    refundedPaymentId: null,
    ...overrides,
  }
}

async function customerWith(
  billing: ReturnType<typeof useFakeBilling>,
  ...subscriptions: BillingSubscription[]
): Promise<User> {
  const user = await UserFactory.create()
  await BillingCustomerFactory.merge({ userId: user.id, customerId: 'cus_1' }).create()
  billing.gateway.subscriptions.set('cus_1', subscriptions)
  return user
}

test.group('SubscriptionService.openCheckout', (group) => {
  const billing = setupGroup(group)

  test('creates the customer, then opens the payment page', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const subscriptions = await service()

    const url = await subscriptions.openCheckout(user, 'year')

    assert.equal(url, 'https://checkout.example.test/session')
    assert.deepEqual(billing.gateway.customers, [{ userId: user.id, email: user.email }])
    const row = await db.from('billing_customers').where('user_id', user.id).firstOrFail()
    assert.equal(row.customer_id, `cus_${user.id}`)
    const [request] = billing.gateway.checkouts
    assert.deepInclude(request, { customerId: `cus_${user.id}`, interval: 'year', locale: 'fr' })
    assert.match(request!.successUrl, /\/settings\/account\?checkout=success$/)
    assert.match(request!.cancelUrl, /\/settings\/account$/)
  })

  test('keeps the same customer next time, with the current address', async ({ assert }) => {
    const user = await customerWith(billing)
    const subscriptions = await service()

    await subscriptions.openCheckout(user, 'month')

    assert.lengthOf(billing.gateway.customers, 0)
    assert.deepEqual(billing.gateway.emails, [['cus_1', user.email]])
  })

  test('two first checkouts at once keep one customer', async ({ assert }) => {
    const user = await UserFactory.create()
    const subscriptions = await service()

    await Promise.all([
      subscriptions.openCheckout(user, 'month'),
      subscriptions.openCheckout(user, 'month'),
    ])

    assert.lengthOf(await db.from('billing_customers').where('user_id', user.id), 1)
  })

  test('refuses a second subscription, paid, late or suspended', async ({ assert }) => {
    for (const state of ['active', 'late', 'suspended'] as const) {
      await truncateDb()
      const user = await customerWith(billing, subscriptionOf({ state }))
      const subscriptions = await service()

      const error = await errorOf(() => subscriptions.openCheckout(user, 'month'))

      assert.instanceOf(error, AlreadySubscribedError)
    }
    assert.lengthOf(billing.gateway.checkouts, 0)
  })

  test('lets an account subscribe again once its subscription ended', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf({ state: 'ended' }))
    const subscriptions = await service()

    await subscriptions.openCheckout(user, 'month')

    assert.lengthOf(billing.gateway.checkouts, 1)
  })

  test('refuses an account given the paid plan without an end', async ({ assert }) => {
    const user = await UserFactory.merge({ plan: 'pro', planExpiresAt: null }).create()
    const subscriptions = await service()

    const error = await errorOf(() => subscriptions.openCheckout(user, 'month'))

    assert.instanceOf(error, AlreadySubscribedError)
  })

  test('refuses when nothing is sold', async ({ assert }) => {
    const user = await UserFactory.create()
    billing.gateway.isAvailable = false
    const subscriptions = await service()

    assert.instanceOf(
      await errorOf(() => subscriptions.openCheckout(user, 'month')),
      BillingUnavailableError
    )
    assert.instanceOf(await errorOf(() => subscriptions.openPortal(user)), BillingUnavailableError)
  })
})

test.group('SubscriptionService.openPortal', (group) => {
  const billing = setupGroup(group)

  test("opens the account's own portal", async ({ assert }) => {
    const user = await customerWith(billing)
    const subscriptions = await service()

    const url = await subscriptions.openPortal(user)

    assert.equal(url, 'https://portal.example.test/session')
    assert.equal(billing.gateway.portals[0]!.customerId, 'cus_1')
  })

  test('has none for an account that never paid', async ({ assert }) => {
    await customerWith(billing)
    const other = await UserFactory.create()
    const subscriptions = await service()

    const error = await errorOf(() => subscriptions.openPortal(other))

    assert.instanceOf(error, NoBillingCustomerError)
  })
})

test.group('SubscriptionService.handleEvent', (group) => {
  const billing = setupGroup(group)

  test('a paid subscription gives the paid plan, to its account only', async ({ assert }) => {
    const subscription = subscriptionOf()
    const user = await customerWith(billing, subscription)
    const other = await UserFactory.create()
    const subscriptions = await service()

    await subscriptions.handleEvent(eventOf())

    await user.refresh()
    assert.equal(user.plan, 'pro')
    assert.equal(
      user.planExpiresAt!.toMillis(),
      subscription.periodEnd.plus({ days: renewalMarginDays }).toMillis()
    )
    await other.refresh()
    assert.equal(other.plan, 'free')
  })

  test('a renewal moves the end of the plan', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf())
    const subscriptions = await service()
    await subscriptions.handleEvent(eventOf())
    const periodEnd = nowInSeconds().plus({ days: 45 })
    billing.gateway.subscriptions.set('cus_1', [subscriptionOf({ periodEnd })])

    await subscriptions.handleEvent(eventOf({ id: 'evt_2' }))

    await user.refresh()
    assert.equal(
      user.planExpiresAt!.toMillis(),
      periodEnd.plus({ days: renewalMarginDays }).toMillis()
    )
  })

  test('a failed renewal leaves the grace days only', async ({ assert }) => {
    const periodStart = nowInSeconds().minus({ days: 1 })
    const periodEnd = periodStart.plus({ years: 1 })
    const late = subscriptionOf({ state: 'late', periodStart, periodEnd })
    const user = await customerWith(billing, late)
    const subscriptions = await service()

    await subscriptions.handleEvent(eventOf())

    await user.refresh()
    assert.equal(
      user.planExpiresAt!.toMillis(),
      periodStart.plus({ days: failedPaymentGraceDays }).toMillis()
    )
  })

  test('a cancelled subscription keeps the plan name and dates its end', async ({ assert }) => {
    const endedAt = nowInSeconds().minus({ hours: 1 })
    const user = await customerWith(billing, subscriptionOf({ state: 'ended', endedAt }))
    const subscriptions = await service()

    await subscriptions.handleEvent(eventOf())

    await user.refresh()
    assert.equal(user.plan, 'pro')
    assert.equal(user.planExpiresAt!.toMillis(), endedAt.toMillis())
  })

  test('handles an event once', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf())
    const subscriptions = await service()
    await subscriptions.handleEvent(eventOf())
    billing.gateway.subscriptions.set('cus_1', [subscriptionOf({ endsAt: nowInSeconds() })])

    await subscriptions.handleEvent(eventOf())

    await user.refresh()
    assert.isTrue(user.planExpiresAt! > DateTime.now())
    assert.lengthOf(await db.from('billing_events'), 1)
  })

  test('an old event delivered last does not undo the current state', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf())
    const subscriptions = await service()

    await subscriptions.handleEvent(eventOf({ id: 'evt_2' }))
    await subscriptions.handleEvent(eventOf({ id: 'evt_1', type: 'customer.subscription.deleted' }))

    await user.refresh()
    assert.isTrue(user.planExpiresAt! > DateTime.now())
  })

  test('the same event received twice at once is handled once', async ({ assert }) => {
    await customerWith(billing, subscriptionOf())
    const subscriptions = await service()

    await Promise.all([
      subscriptions.handleEvent(eventOf()),
      subscriptions.handleEvent(eventOf()),
      subscriptions.handleEvent(eventOf({ id: 'evt_2' })),
    ])

    assert.lengthOf(await db.from('billing_events'), 2)
  })

  test('a failure forgets the event, so that it can come again', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf())
    const subscriptions = await service()
    billing.gateway.isDown = true

    const error = await errorOf(() => subscriptions.handleEvent(eventOf()))

    assert.instanceOf(error, BillingProviderError)
    assert.lengthOf(await db.from('billing_events'), 0)
    billing.gateway.isDown = false
    await subscriptions.handleEvent(eventOf())
    await user.refresh()
    assert.equal(user.plan, 'pro')
  })

  test('ignores an unknown customer and a first payment never made', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf({ state: 'pending' }))
    const subscriptions = await service()

    await subscriptions.handleEvent(eventOf())
    await subscriptions.handleEvent(eventOf({ id: 'evt_2', customerId: 'cus_unknown' }))
    await subscriptions.handleEvent(eventOf({ id: 'evt_3', customerId: null }))

    await user.refresh()
    assert.equal(user.plan, 'free')
    assert.isNull(user.planExpiresAt)
  })

  test('leaves a plan given without an end alone', async ({ assert }) => {
    const user = await customerWith(
      billing,
      subscriptionOf({ state: 'ended', endedAt: nowInSeconds() })
    )
    await user.merge({ plan: 'pro', planExpiresAt: null }).save()
    const subscriptions = await service()

    await subscriptions.handleEvent(eventOf())

    await user.refresh()
    assert.equal(user.plan, 'pro')
    assert.isNull(user.planExpiresAt)
  })
})

test.group('SubscriptionService.handleEvent: refunds', (group) => {
  const billing = setupGroup(group)
  const refund = eventOf({ type: 'charge.refunded', refundedPaymentId: 'pi_1' })

  test('a refund of the current period ends the subscription and the plan', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf({ latestInvoiceId: 'in_2' }))
    billing.gateway.invoices.set('pi_1', 'in_2')
    const subscriptions = await service()

    await subscriptions.handleEvent(refund)

    assert.deepEqual(billing.gateway.cancelled, [['now', 'sub_1']])
    await user.refresh()
    assert.isTrue(user.planExpiresAt! <= DateTime.now())
  })

  test('a refund of an older period, or of no invoice, changes nothing', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf({ latestInvoiceId: 'in_2' }))
    billing.gateway.invoices.set('pi_1', 'in_1')
    const subscriptions = await service()

    await subscriptions.handleEvent(refund)
    await subscriptions.handleEvent({ ...refund, id: 'evt_2', refundedPaymentId: 'pi_other' })

    assert.lengthOf(billing.gateway.cancelled, 0)
    await user.refresh()
    assert.isTrue(user.planExpiresAt! > DateTime.now())
  })
})

test.group('SubscriptionService: an account that leaves', (group) => {
  const billing = setupGroup(group)

  test('stopRenewal keeps the paid period and is not asked twice', async ({ assert }) => {
    const subscription = subscriptionOf()
    const user = await customerWith(billing, subscription)
    const subscriptions = await service()

    await subscriptions.stopRenewal(user.id)
    await subscriptions.stopRenewal(user.id)

    assert.deepEqual(billing.gateway.cancelled, [['period_end', 'sub_1']])
    await user.refresh()
    assert.equal(user.planExpiresAt!.toMillis(), subscription.periodEnd.toMillis())
  })

  test('stopRenewal ends at once what is not paid', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf({ state: 'late' }))
    const subscriptions = await service()

    await subscriptions.stopRenewal(user.id)

    assert.deepEqual(billing.gateway.cancelled, [['now', 'sub_1']])
  })

  test('endAll ends every subscription still running', async ({ assert }) => {
    const user = await customerWith(
      billing,
      subscriptionOf({ id: 'sub_1', state: 'ended' }),
      subscriptionOf({ id: 'sub_2', endsAt: nowInSeconds().plus({ months: 6 }) }),
      subscriptionOf({ id: 'sub_3', state: 'pending' })
    )
    const subscriptions = await service()

    await subscriptions.endAll(user.id)

    assert.deepEqual(billing.gateway.cancelled, [
      ['now', 'sub_2'],
      ['now', 'sub_3'],
    ])
  })

  test('an account that never paid asks nothing of the provider', async ({ assert }) => {
    const user = await UserFactory.create()
    billing.gateway.isDown = true
    const subscriptions = await service()

    await subscriptions.stopRenewal(user.id)
    await subscriptions.endAll(user.id)

    assert.lengthOf(billing.gateway.cancelled, 0)
  })
})

test.group('SubscriptionService.reconcile', (group) => {
  const billing = setupGroup(group)

  test('catches up with an event that never came', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf())
    const subscriptions = await service()

    const outcome = await subscriptions.reconcile()

    assert.deepEqual(outcome, { checked: 1, failed: 0 })
    await user.refresh()
    assert.equal(user.plan, 'pro')
  })

  test('stops the renewal of a deleted account', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf())
    await user.merge({ deletedAt: DateTime.now() }).save()
    const subscriptions = await service()

    await subscriptions.reconcile()

    assert.deepEqual(billing.gateway.cancelled, [['period_end', 'sub_1']])
  })

  test('counts an account that failed and goes on', async ({ assert }) => {
    const user = await customerWith(billing, subscriptionOf())
    await BillingCustomerFactory.merge({ customerId: 'cus_broken' }).create()
    const read = billing.gateway.subscriptionsOf.bind(billing.gateway)
    billing.gateway.subscriptionsOf = async (customerId) => {
      if (customerId === 'cus_broken') throw new BillingProviderError(new Error('down'))
      return read(customerId)
    }
    const subscriptions = await service()

    const outcome = await subscriptions.reconcile()

    assert.deepEqual(outcome, { checked: 1, failed: 1 })
    await user.refresh()
    assert.equal(user.plan, 'pro')
  })

  test('forgets the old events only', async ({ assert }) => {
    const old = DateTime.now().minus({ days: billingEventRetentionDays + 1 })
    await db.table('billing_events').multiInsert([
      { id: 'evt_old', type: 'x', received_at: old.toJSDate() },
      { id: 'evt_new', type: 'x', received_at: new Date() },
    ])
    const subscriptions = await service()

    await subscriptions.reconcile()

    const left = await db.from('billing_events').select('id')
    assert.deepEqual(left, [{ id: 'evt_new' }])
  })

  test('does nothing where nothing is sold', async ({ assert }) => {
    await customerWith(billing, subscriptionOf())
    billing.gateway.isAvailable = false
    const subscriptions = await service()

    assert.deepEqual(await subscriptions.reconcile(), { checked: 0, failed: 0 })
  })
})
