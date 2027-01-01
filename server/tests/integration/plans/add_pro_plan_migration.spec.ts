import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { maxAttachmentBytes } from '@calepin/shared'
import AddProPlan from '#database/migrations/1799000100000_add_pro_plan'
import { UserFactory } from '#database/factories/user_factory'
import { AttachmentFactory } from '#database/factories/attachment_factory'

test.group('add_pro_plan migration: rollback', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('an image over 1 MB can still be deleted, and no account stays on Pro', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('pro').create()
    const large = await AttachmentFactory.merge({
      userId: user.id,
      sizeBytes: maxAttachmentBytes + 1,
    }).create()

    await new AddProPlan(db.connection(), 'rollback', false).execDown()
    await db
      .from('attachments')
      .where('id', large.id)
      .update({ deleted_at: DateTime.now().toSQL() })

    const row = await db.from('attachments').where('id', large.id).firstOrFail()
    assert.isNotNull(row.deleted_at)
    const account = await db.from('users').where('id', user.id).firstOrFail()
    assert.equal(account.plan, 'free')
  })
})
