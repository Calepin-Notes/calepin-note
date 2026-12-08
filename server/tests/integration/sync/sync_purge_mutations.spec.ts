import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import SyncPurgeMutations from '#commands/sync_purge_mutations'
import SyncMutationService from '#services/sync_mutation_service'
import { syncMutationRetentionDays } from '#constants/sync'
import { UserFactory } from '#database/factories/user_factory'
import { SyncMutationFactory } from '#database/factories/sync_mutation_factory'

/**
 * Stored results of two users, created `ageInDays` days ago each.
 */
async function storedResults(ageInDays: number[]): Promise<string[]> {
  const [alice, bob] = await UserFactory.createMany(2)
  const rows = await SyncMutationFactory.merge(
    ageInDays.map((_, index) => ({ userId: (index % 2 === 0 ? alice : bob)!.id }))
  ).createMany(ageInDays.length)
  for (const [index, row] of rows.entries()) {
    await db
      .from('sync_mutations')
      .where('mutation_id', row.mutationId)
      .update({ created_at: DateTime.now().minus({ days: ageInDays[index] }).toJSDate() })
  }
  return rows.map((row) => row.mutationId)
}

async function remainingIds(): Promise<string[]> {
  const rows = await db.from('sync_mutations').select('mutation_id')
  return rows.map((row) => row.mutation_id)
}

test.group('SyncMutationService.purgeOlderThan', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('deletes the results older than the window, for every user', async ({ assert }) => {
    const [old, older, recent] = await storedResults([31, 400, 29])
    const service = await app.container.make(SyncMutationService)

    const deleted = await service.purgeOlderThan(30)

    assert.equal(deleted, 2)
    assert.sameMembers(await remainingIds(), [recent!])
    assert.notInclude(await remainingIds(), old)
    assert.notInclude(await remainingIds(), older)
  })

  test('deletes nothing when every result is recent', async ({ assert }) => {
    await storedResults([0, 1])
    const service = await app.container.make(SyncMutationService)

    const deleted = await service.purgeOlderThan(30)

    assert.equal(deleted, 0)
    assert.lengthOf(await remainingIds(), 2)
  })
})

test.group('sync:purge-mutations command', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test(`purges with the default window of ${syncMutationRetentionDays} days`, async ({
    assert,
  }) => {
    const [, recent] = await storedResults([syncMutationRetentionDays + 1, 1])
    const command = await ace.create(SyncPurgeMutations, [])

    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/Deleted 1 stored sync result/)
    assert.sameMembers(await remainingIds(), [recent!])
  })

  test('accepts another window with --days', async ({ assert }) => {
    const [, recent] = await storedResults([8, 6])
    const command = await ace.create(SyncPurgeMutations, ['--days=7'])

    await command.exec()

    command.assertSucceeded()
    assert.sameMembers(await remainingIds(), [recent!])
  })

  test('refuses a window under one day and deletes nothing', async ({ assert }) => {
    await storedResults([400])
    const command = await ace.create(SyncPurgeMutations, ['--days=0'])

    await command.exec()

    command.assertFailed()
    assert.lengthOf(await remainingIds(), 1)
  })
})
