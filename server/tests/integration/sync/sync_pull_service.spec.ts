import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import SyncPullService from '#services/sync_pull_service'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'

test.group('SyncPullService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test("returns the owner's changes only, in sync_seq order", async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const tag = await TagFactory.merge({ userId: alice!.id }).create()
    await NoteFactory.merge({ userId: bob!.id }).create()
    const note = await NoteFactory.merge({ userId: alice!.id }).create()
    const service = await app.container.make(SyncPullService)

    const page = await service.pull(alice!, { since: 0, limit: 10 })

    assert.deepEqual(
      page.changes.map((change) => [change.entity, change.row.id]),
      [
        ['tags', tag.id],
        ['notebooks', note.notebookId],
        ['notes', note.id],
      ]
    )
    assert.equal(page.nextSeq, note.syncSeq)
    assert.isFalse(page.hasMore)
  })

  test('stops at the limit', async ({ assert }) => {
    const user = await UserFactory.create()
    await TagFactory.merge({ userId: user.id }).createMany(3)
    const service = await app.container.make(SyncPullService)

    const page = await service.pull(user, { since: 0, limit: 2 })

    assert.lengthOf(page.changes, 2)
    assert.isTrue(page.hasMore)
  })
})
