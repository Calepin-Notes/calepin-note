import factory from '@adonisjs/lucid/factories'
import BillingCustomer from '#models/billing_customer'
import { ensureOwner } from '#database/factories/synced_defaults'

/** Customer of an account at the payment provider; owner overridable with `.merge(…)`. */
export const BillingCustomerFactory = factory
  .define(BillingCustomer, ({ faker }) => ({
    customerId: `cus_${faker.string.alphanumeric(14)}`,
  }))
  .before('create', async (_, customer, ctx) => {
    await ensureOwner(customer, ctx)
  })
  .build()
