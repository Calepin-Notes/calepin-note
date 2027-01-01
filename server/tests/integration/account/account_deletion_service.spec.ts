import { setTimeout } from 'node:timers/promises'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import db from '@adonisjs/lucid/services/db'
import mail from '@adonisjs/mail/services/main'
import limiter from '@adonisjs/limiter/services/main'
import { accountDeletionGraceDays } from '@calepin/shared'
import User from '#models/user'
import AccountsPurgeDeleted from '#commands/accounts_purge_deleted'
import AccountDeletionMail from '#mails/account_deletion_mail'
import AccountDeletionService from '#services/account_deletion_service'
import AttachmentService from '#services/attachment_service'
import AttachmentStorage from '#services/attachment_storage'
import { InvalidCredentialsError } from '#exceptions/auth_errors'
import { InvalidTwoFactorCodeError } from '#exceptions/two_factor_errors'
import { AccountRestoreExpiredError } from '#exceptions/account_errors'
import { truncateDb } from '#tests/utils/db'
import { subscriptionOf, useFakeBilling } from '#tests/utils/billing'
import SubscriptionService from '#billing/subscription_service'
import { errorOf, totpCodeAt } from '#tests/utils/two_factor'
import { BillingCustomerFactory } from '#database/factories/billing_customer_factory'
import {
  DEFAULT_TEST_PASSWORD,
  DEFAULT_TEST_RECOVERY_CODES,
  UserFactory,
} from '#database/factories/user_factory'
import {
  deletedDaysAgo,
  overdue,
  rowCountsOf,
  seedAccountData,
  userOwnedTables,
} from '#tests/utils/account_deletion'

const password = DEFAULT_TEST_PASSWORD

/**
 * The purge writes files and opens its own transactions: the tables are
 * emptied between tests instead of a global transaction.
 */
function setupGroup(group: Parameters<Parameters<typeof test.group>[1]>[0]) {
  const billing = useFakeBilling(group)
  group.each.setup(() => truncateDb())
  group.each.setup(() => limiter.clear())
  group.each.setup(() => {
    mail.fake()
    return () => mail.restore()
  })
  group.each.setup(async () => {
    deletion = await service()
  })
  return billing
}

let deletion: AccountDeletionService

async function deletedAtOf(userId: string): Promise<DateTime | null> {
  const stored = await User.findOrFail(userId)
  return stored.deletedAt
}

function service(): Promise<AccountDeletionService> {
  return app.container.make(AccountDeletionService)
}

function emptyCounts(counts: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.keys(counts).map((table) => [table, 0]))
}

test.group('AccountDeletionService.request', (group) => {
  setupGroup(group)

  test('marks the account deleted and answers the purge date', async ({ assert }) => {
    const user = await UserFactory.create()
    const before = DateTime.now()

    const purgeAt = await deletion.request(user, { password })

    const stored = await User.findOrFail(user.id)
    assert.isNotNull(stored.deletedAt)
    assert.isTrue(stored.deletedAt! >= before.minus({ seconds: 1 }))
    assert.equal(
      purgeAt.toMillis(),
      stored.deletedAt!.plus({ days: accountDeletionGraceDays }).toMillis()
    )
  })

  test('deletes the MCP tokens and the e-mail links of the account only', async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await seedAccountData(alice!)
    await seedAccountData(bob!)

    await deletion.request(alice!, { password })

    const aliceRows = await rowCountsOf(alice!.id)
    const bobRows = await rowCountsOf(bob!.id)
    assert.equal(aliceRows.auth_access_tokens, 0)
    assert.equal(aliceRows.user_tokens, 0)
    assert.equal(aliceRows.notes, 1)
    assert.equal(bobRows.auth_access_tokens, 1)
    assert.equal(bobRows.user_tokens, 1)
  })

  test('sends the confirmation e-mail with the purge date', async ({ assert }) => {
    const user = await UserFactory.merge({ locale: 'fr' }).create()
    const fake = mail.fake()

    const purgeAt = await deletion.request(user, { password })

    const sent = fake.mails.sent((message) => message instanceof AccountDeletionMail)
    assert.lengthOf(sent, 1)
    const message = sent[0] as AccountDeletionMail
    assert.equal(message.purgeAt.toMillis(), purgeAt.toMillis())
    assert.match(message.signInLink, /\/login$/)
  })

  test('refuses a wrong password and changes nothing', async ({ assert }) => {
    const user = await UserFactory.create()

    const error = await errorOf(async () => deletion.request(user, { password: 'wrong-password' }))

    assert.instanceOf(error, InvalidCredentialsError)
    assert.isNull(await deletedAtOf(user.id))
  })

  test('asks for the code when two-factor authentication is on', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const error = await errorOf(async () => deletion.request(user, { password }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
    assert.isNull(await deletedAtOf(user.id))
  })

  test('accepts a right recovery code and spends it', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    await deletion.request(user, {
      password,
      recoveryCode: DEFAULT_TEST_RECOVERY_CODES[0],
    })

    const stored = await User.findOrFail(user.id)
    assert.isNotNull(stored.deletedAt)
    assert.lengthOf(stored.recoveryCodes ?? [], DEFAULT_TEST_RECOVERY_CODES.length - 1)
  })

  test('refuses a wrong TOTP code', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    // A code of a far past time step is never accepted now.
    const code = await totpCodeAt(1_000_000_000)

    const error = await errorOf(async () => deletion.request(user, { password, code }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
    assert.isNull(await deletedAtOf(user.id))
  })
})

test.group('AccountDeletionService.restore', (group) => {
  setupGroup(group)

  test('clears the deletion mark', async ({ assert }) => {
    const user = await UserFactory.apply('deleted').create()

    const restored = await deletion.restore(user.id)

    assert.isNull(restored.deletedAt)
    assert.isNull(await deletedAtOf(user.id))
  })

  test('leaves an active account as it is', async ({ assert }) => {
    const user = await UserFactory.create()

    const restored = await deletion.restore(user.id)

    assert.equal(restored.id, user.id)
    assert.isNull(restored.deletedAt)
  })

  test('throws AccountRestoreExpiredError once the account is purged', async ({ assert }) => {
    const error = await errorOf(async () =>
      deletion.restore('0190c0de-0000-7000-8000-00000000abcd')
    )

    assert.instanceOf(error, AccountRestoreExpiredError)
  })
})

test.group('AccountDeletionService.purgeDue', (group) => {
  setupGroup(group)

  test('every user-owned table is checked', async ({ assert }) => {
    const owned = await userOwnedTables()
    const tables = owned.map((entry) => entry.table)

    assert.includeMembers(tables, [
      'notebooks',
      'notes',
      'tags',
      'note_tags',
      'templates',
      'assistant_prompts',
      'note_revisions',
      'note_task_checks',
      'sync_mutations',
      'agent_activity',
      'attachments',
      'shared_notes',
      'auth_access_tokens',
      'user_tokens',
      'sessions',
      'billing_customers',
    ])
  })

  test('leaves no row in any user-owned table and no attachment file', async ({ assert }) => {
    const user = await UserFactory.create()
    const attachmentId = await seedAccountData(user)
    await overdue(user)
    const storage = await app.container.make(AttachmentStorage)
    assert.isTrue(await storage.exists(user.id, attachmentId))

    const outcome = await deletion.purgeDue()

    assert.deepEqual(outcome, { purged: 1, failed: 0 })
    const counts = await rowCountsOf(user.id)
    assert.deepEqual(counts, emptyCounts(counts))
    assert.isFalse(await storage.exists(user.id, attachmentId))
  })

  test("leaves the other users' rows and files untouched", async ({ assert }) => {
    const [gone, kept] = await UserFactory.createMany(2)
    await seedAccountData(gone!)
    const keptAttachment = await seedAccountData(kept!)
    const keptBefore = await rowCountsOf(kept!.id)
    await overdue(gone!)

    await deletion.purgeDue()

    assert.deepEqual(await rowCountsOf(kept!.id), keptBefore)
    const storage = await app.container.make(AttachmentStorage)
    assert.isTrue(await storage.exists(kept!.id, keptAttachment))
  })

  test('keeps an account still within its grace period', async ({ assert }) => {
    const user = await UserFactory.create()
    await seedAccountData(user)
    await deletedDaysAgo(user, accountDeletionGraceDays - 1)

    const outcome = await deletion.purgeDue()

    assert.deepEqual(outcome, { purged: 0, failed: 0 })
    const counts = await rowCountsOf(user.id)
    assert.equal(counts.notes, 1)
  })

  test('is idempotent: a second run finds nothing to purge', async ({ assert }) => {
    const user = await UserFactory.create()
    await seedAccountData(user)
    await overdue(user)
    await deletion.purgeDue()
    const second = await deletion.purgeDue()

    assert.deepEqual(second, { purged: 0, failed: 0 })
  })

  test('keeps the account and its rows when its files cannot be removed', async ({ assert }) => {
    const user = await UserFactory.create()
    await seedAccountData(user)
    await overdue(user)
    const failing = await app.container.make(AttachmentService)
    failing.deleteAllForUser = async () => {
      throw new Error('disk unavailable')
    }
    app.container.swap(AttachmentService, () => failing)

    try {
      const subject = await service()
      const outcome = await subject.purgeDue()

      assert.deepEqual(outcome, { purged: 0, failed: 1 })
      const counts = await rowCountsOf(user.id)
      assert.equal(counts.users, 1)
    } finally {
      app.container.restore(AttachmentService)
    }
  })

  test('the accounts:purge-deleted command purges the overdue accounts', async ({ assert }) => {
    const [gone, kept] = await UserFactory.createMany(2)
    await overdue(gone!)

    const command = await ace.create(AccountsPurgeDeleted, [])
    await command.exec()

    command.assertSucceeded()
    assert.isNull(await User.find(gone!.id))
    assert.isNotNull(await User.find(kept!.id))
    assert.lengthOf(await db.from('users'), 1)
  })
})

test.group('AccountDeletionService: subscriptions', (group) => {
  const billing = setupGroup(group)

  async function subscriber() {
    const user = await UserFactory.create()
    await BillingCustomerFactory.merge({ userId: user.id, customerId: 'cus_1' }).create()
    billing.gateway.subscriptions.set('cus_1', [subscriptionOf()])
    return user
  }

  test('a deletion request stops the renewal', async ({ assert }) => {
    const user = await subscriber()

    await deletion.request(user, { password })

    assert.deepEqual(billing.gateway.cancelled, [['period_end', 'sub_1']])
  })

  test('a deletion request stands when the payment provider is down', async ({ assert }) => {
    const user = await subscriber()
    billing.gateway.isDown = true

    await deletion.request(user, { password })

    assert.isNotNull(await deletedAtOf(user.id))
  })

  test('the purge ends the subscription first', async ({ assert }) => {
    const user = await subscriber()
    await overdue(user)

    const outcome = await deletion.purgeDue()

    assert.deepEqual(outcome, { purged: 1, failed: 0 })
    assert.deepEqual(billing.gateway.cancelled, [['now', 'sub_1']])
    assert.isNull(await User.find(user.id))
  })

  test('the event of the cancellation may come during the purge', async ({ assert }) => {
    const user = await subscriber()
    await overdue(user)
    const subscriptions = await app.container.make(SubscriptionService)
    const cancel = billing.gateway.cancelNow.bind(billing.gateway)
    let event: Promise<void> | undefined
    billing.gateway.cancelNow = async (id) => {
      await cancel(id)
      event = subscriptions.handleEvent({
        id: 'evt_1',
        type: 'customer.subscription.deleted',
        customerId: 'cus_1',
        refundedPaymentId: null,
      })
      // Long enough for the event to wait on the account the purge holds.
      await setTimeout(200)
    }

    const outcome = await deletion.purgeDue()

    assert.deepEqual(outcome, { purged: 1, failed: 0 })
    await assert.doesNotReject(() => event!)
    assert.isNull(await User.find(user.id))
  })

  test('the purge waits while the subscription cannot be ended', async ({ assert }) => {
    const user = await subscriber()
    await overdue(user)
    billing.gateway.isDown = true

    const outcome = await deletion.purgeDue()

    assert.deepEqual(outcome, { purged: 0, failed: 1 })
    assert.isNotNull(await User.find(user.id))
  })
})
