import { v7 as uuidv7 } from 'uuid'
import { compose } from '@adonisjs/core/helpers'
import { beforeCreate } from '@adonisjs/lucid/orm'
import { BillingCustomerSchema } from '#database/schema'
import { withOwner } from '#models/mixins/owned'

/**
 * The customer of an account at the payment provider (SPEC §9), created at
 * its first checkout. Server-only, never synced; goes away with the account.
 */
export default class BillingCustomer extends compose(BillingCustomerSchema, withOwner()) {
  static selfAssignPrimaryKey = true

  @beforeCreate()
  static assignId(customer: BillingCustomer) {
    customer.id ??= uuidv7()
  }
}
