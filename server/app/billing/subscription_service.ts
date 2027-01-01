import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import logger from '@adonisjs/core/services/logger'
import db from '@adonisjs/lucid/services/db'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import { freePlan, type BillingInterval, type Locale } from '@calepin/shared'
import env from '#start/env'
import User from '#models/user'
import BillingCustomer from '#models/billing_customer'
import BillingGateway from '#billing/billing_gateway'
import OwnedRepository from '#services/owned_repository'
import { billingEventRetentionDays, billingReturnPath } from '#constants/billing'
import { blocksCheckout, isRunning, latestPaidUntil } from '#helpers/billing'
import { appLink } from '#helpers/urls'
import {
  AlreadySubscribedError,
  BillingUnavailableError,
  NoBillingCustomerError,
} from '#exceptions/billing_errors'
import type { BillingEvent, BillingReconcileOutcome } from '#types/billing'

/** Advisory lock namespace, apart from the one of the sync writes (`syncLockNamespace`). */
const billingLockNamespace = 503

/**
 * The paid plan of an account (SPEC §9): opens the payment pages, and turns
 * the subscriptions held by the provider into `users.plan` and
 * `users.plan_expires_at`, the only two fields the rest of the app reads.
 *
 * An event of the provider is only a hint that something changed: the
 * subscriptions are read again each time, under a lock per account, so late,
 * repeated or disordered events all lead to the same state.
 */
@inject()
export default class SubscriptionService {
  constructor(private gateway: BillingGateway) {}

  /**
   * Address of the payment page. Throws `AlreadySubscribedError` when the
   * account has a subscription, or a paid plan given without an end.
   */
  async openCheckout(user: User, interval: BillingInterval): Promise<string> {
    this.assertAvailable()
    if (isGranted(user)) throw new AlreadySubscribedError()
    const customerId = await this.customerFor(user)
    const subscriptions = await this.gateway.subscriptionsOf(customerId)
    if (subscriptions.some(blocksCheckout)) throw new AlreadySubscribedError()
    return this.gateway.openCheckout({
      customerId,
      interval,
      locale: user.locale as Locale | null,
      successUrl: returnUrl({ checkout: 'success' }),
      cancelUrl: returnUrl(),
    })
  }

  /** Address of the page where the subscription is managed. Throws `NoBillingCustomerError`. */
  async openPortal(user: User): Promise<string> {
    this.assertAvailable()
    const customer = await customersOf(user.id).query().first()
    if (!customer) throw new NoBillingCustomerError()
    return this.gateway.openPortal({
      customerId: customer.customerId,
      locale: user.locale as Locale | null,
      returnUrl: returnUrl(),
    })
  }

  /**
   * Handles a verified event once: its id is kept with the change it made,
   * and a failure keeps neither, so that the provider sends it again.
   */
  async handleEvent(event: BillingEvent): Promise<void> {
    await db.transaction(async (trx) => {
      const isNew = await this.recordEvent(event, trx)
      if (!isNew || !event.customerId) return
      const row = await trx
        .from('billing_customers')
        .where('customer_id', event.customerId)
        .select('user_id')
        .first()
      if (!row) {
        logger.warn({ eventId: event.id, type: event.type }, 'billing event of an unknown customer')
        return
      }
      if (event.refundedPaymentId) {
        await this.endRefunded(event.customerId, event.refundedPaymentId)
      }
      await this.refresh(row.user_id, trx)
    })
  }

  /**
   * The account is leaving: it is not charged again. A paid period runs to
   * its end, in case the deletion is cancelled; an unpaid one stops now.
   */
  async stopRenewal(userId: string): Promise<void> {
    await db.transaction(async (trx) => {
      const customer = await lockedCustomer(userId, trx)
      if (!customer) return
      const subscriptions = await this.gateway.subscriptionsOf(customer.customerId)
      for (const subscription of subscriptions.filter(isRunning)) {
        if (subscription.state !== 'active') await this.gateway.cancelNow(subscription.id)
        else if (!subscription.endsAt) await this.gateway.cancelAtPeriodEnd(subscription.id)
      }
      await this.refresh(userId, trx)
    })
  }

  /** Ends every subscription at once, before the account is erased. */
  async endAll(userId: string): Promise<void> {
    const customer = await customersOf(userId).query().first()
    if (!customer) return
    const subscriptions = await this.gateway.subscriptionsOf(customer.customerId)
    for (const { id } of subscriptions.filter(isRunning)) await this.gateway.cancelNow(id)
  }

  /**
   * Nightly check of every customer against the provider: catches up with
   * the events that never came and the renewals a deletion could not stop.
   * Also forgets the ids of old events. Idempotent.
   */
  async reconcile(now: DateTime = DateTime.now()): Promise<BillingReconcileOutcome> {
    const outcome: BillingReconcileOutcome = { checked: 0, failed: 0 }
    if (!this.gateway.isAvailable) return outcome
    const cutoff = now.minus({ days: billingEventRetentionDays })
    await db.from('billing_events').where('received_at', '<', cutoff.toJSDate()).delete()
    const customers: Array<{ id: string; deleted_at: Date | null }> = await db
      .from('billing_customers')
      .join('users', 'users.id', 'billing_customers.user_id')
      .select('users.id', 'users.deleted_at')
    for (const { id, deleted_at: deletedAt } of customers) {
      try {
        if (deletedAt) await this.stopRenewal(id)
        else await db.transaction((trx) => this.refresh(id, trx))
        outcome.checked += 1
      } catch (error) {
        outcome.failed += 1
        logger.error({ userId: id, err: error }, 'subscription check failed')
      }
    }
    return outcome
  }

  /** Writes the plan the account's subscriptions give now. */
  private async refresh(userId: string, trx: TransactionClientContract): Promise<void> {
    const customer = await lockedCustomer(userId, trx)
    if (!customer) return
    const expiresAt = latestPaidUntil(await this.gateway.subscriptionsOf(customer.customerId))
    if (!expiresAt) return
    const user = await User.query({ client: trx }).where('id', userId).forUpdate().first()
    // Null when the account was purged while the provider answered.
    if (!user || isGranted(user)) return
    if (user.plan === 'pro' && user.planExpiresAt?.toMillis() === expiresAt.toMillis()) return
    await user.merge({ plan: 'pro', planExpiresAt: expiresAt }).save()
    logger.info({ userId, planExpiresAt: expiresAt.toISO() }, 'paid plan updated')
  }

  /**
   * A refund in full of the current period ends the subscription: neither
   * the paid plan nor its renewal goes on. One of an older period, or a
   * partial one, changes nothing.
   */
  private async endRefunded(customerId: string, paymentId: string): Promise<void> {
    const invoiceId = await this.gateway.invoiceOfPayment(paymentId)
    if (!invoiceId) return
    const subscriptions = await this.gateway.subscriptionsOf(customerId)
    for (const subscription of subscriptions.filter(isRunning)) {
      if (subscription.latestInvoiceId === invoiceId) await this.gateway.cancelNow(subscription.id)
    }
  }

  /** Keeps the id of the event; false when it was handled already. */
  private async recordEvent(event: BillingEvent, trx: TransactionClientContract): Promise<boolean> {
    const { rows } = await trx.rawQuery(
      `INSERT INTO billing_events (id, type, received_at) VALUES (?, ?, ?)
       ON CONFLICT (id) DO NOTHING RETURNING id`,
      [event.id, event.type, new Date()]
    )
    return rows.length > 0
  }

  /** The account's customer, created at its first checkout, with its current address. */
  private async customerFor(user: User): Promise<string> {
    const known = await customersOf(user.id).query().first()
    if (known) {
      await this.gateway.updateEmail(known.customerId, user.email)
      return known.customerId
    }
    const customerId = await this.gateway.createCustomer({ userId: user.id, email: user.email })
    return db.transaction(async (trx) => {
      // Two first checkouts at once: the second one takes the customer of the first.
      await User.query({ client: trx }).where('id', user.id).forUpdate().firstOrFail()
      const customers = customersOf(user.id, trx)
      const customer = (await customers.query().first()) ?? (await customers.create({ customerId }))
      return customer.customerId
    })
  }

  private assertAvailable(): void {
    if (!this.gateway.isAvailable) throw new BillingUnavailableError()
  }
}

/** A paid plan given by the operator, without an end: no payment touches it. */
function isGranted(user: User): boolean {
  return user.plan !== freePlan && user.planExpiresAt === null
}

function customersOf(userId: string, trx?: TransactionClientContract) {
  return new OwnedRepository(BillingCustomer, userId, trx)
}

/**
 * The account's customer, one change of its plan at a time until the end of
 * the transaction. An advisory lock, not one on rows: it is held while the
 * provider answers, which must stop neither the sync of the account nor its
 * purge (that one deletes the rows, and would wait in the opposite order).
 */
async function lockedCustomer(userId: string, trx: TransactionClientContract) {
  await trx.rawQuery('SELECT pg_advisory_xact_lock(?, hashtext(?))', [billingLockNamespace, userId])
  return customersOf(userId, trx).query().first()
}

function returnUrl(params: Record<string, string> = {}): string {
  return appLink(env.get('APP_URL'), billingReturnPath, params)
}
