import { BaseSchema } from '@adonisjs/lucid/schema'

/**
 * Payment of the paid plan (SPEC §9, issue #503). `billing_customers` links
 * an account to its customer at the payment provider; `billing_events`
 * keeps the ids of the webhook events already handled. The state of a
 * subscription is not copied here: it is read from the provider, and only
 * `users.plan` and `users.plan_expires_at` come out of it.
 */
export default class extends BaseSchema {
  async up() {
    this.schema.createTable('billing_customers', (table) => {
      table.uuid('id').primary()
      table.uuid('user_id').notNullable().unique().references('users.id').onDelete('CASCADE')
      table.string('customer_id', 255).notNullable().unique()
      table.timestamp('created_at', { useTz: true }).notNullable()
      table.timestamp('updated_at', { useTz: true }).notNullable()
    })
    this.schema.createTable('billing_events', (table) => {
      table.string('id', 255).primary()
      table.string('type', 255).notNullable()
      table.timestamp('received_at', { useTz: true }).notNullable().index()
    })
  }

  async down() {
    this.schema.dropTable('billing_events')
    this.schema.dropTable('billing_customers')
  }
}
