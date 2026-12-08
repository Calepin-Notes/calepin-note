import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import { userRevisionAuthor } from '@calepin/shared'
import Note from '#models/note'
import type User from '#models/user'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import SyncPullService from '#services/sync_pull_service'
import { setupHttpGroup } from '#tests/utils/http'
import { waitForSyncLockWaiter } from '#tests/utils/sync'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'

/**
 * A note creation through the sync write path that stops after taking its
 * `sync_seq`, before committing, until released.
 */
function pausedCreation(writer: EntityWriteService, user: User, notebookId: string) {
  let release!: () => void
  let reportSeq!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  const seqTaken = new Promise<void>((resolve) => (reportSeq = resolve))
  let committed = false
  const done = writer
    .transaction(user.id, async (trx) => {
      const now = DateTime.now()
      const note = await writer.create(new OwnedRepository(Note, user.id, trx), {
        attributes: { id: uuidv7(), notebookId, createdAt: now, updatedAt: now },
        author: userRevisionAuthor,
      })
      reportSeq()
      await released
      return note
    })
    .then((note) => {
      committed = true
      return note
    })
  return { release, seqTaken, done, isCommitted: () => committed }
}

// Functional suite: the two writers must really run on two connections and
// commit, which a global test transaction would prevent.
test.group('Sync writes of one user commit in sync_seq order', (group) => {
  setupHttpGroup(group)

  test('a second writer waits for the first commit; pulls only see a committed prefix', async ({
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const writer = await app.container.make(EntityWriteService)
    const puller = await app.container.make(SyncPullService)
    const since = notebook.syncSeq
    const pulledIds = async () => {
      const page = await puller.pull(user, { since, limit: 100 })
      return page.changes.map((change) => change.row.id)
    }

    const first = pausedCreation(writer, user, notebook.id)
    // Never leave a transaction open when an assertion fails.
    cleanup(async () => {
      first.release()
      await first.done
    })
    await first.seqTaken
    const second = pausedCreation(writer, user, notebook.id)
    cleanup(async () => {
      second.release()
      await second.done
    })
    await waitForSyncLockWaiter()

    const whileFirstHolds = await pulledIds()
    assert.deepEqual(whileFirstHolds, [])
    assert.isFalse(second.isCommitted())

    first.release()
    const firstNote = await first.done
    await second.seqTaken
    const whileSecondHolds = await pulledIds()
    assert.deepEqual(whileSecondHolds, [firstNote.id])

    second.release()
    const secondNote = await second.done
    assert.isBelow(firstNote.syncSeq, secondNote.syncSeq)
    assert.deepEqual(await pulledIds(), [firstNote.id, secondNote.id])
  })

  test("another user's writes never wait on this user's lock", async ({ assert, cleanup }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const [aliceBook, bobBook] = await Promise.all([
      NotebookFactory.merge({ userId: alice!.id }).create(),
      NotebookFactory.merge({ userId: bob!.id }).create(),
    ])
    const writer = await app.container.make(EntityWriteService)
    const aliceWrite = pausedCreation(writer, alice!, aliceBook.id)
    cleanup(async () => {
      aliceWrite.release()
      await aliceWrite.done
    })
    await aliceWrite.seqTaken

    const bobWrite = pausedCreation(writer, bob!, bobBook.id)
    await bobWrite.seqTaken
    bobWrite.release()
    const bobNote = await bobWrite.done

    assert.isFalse(aliceWrite.isCommitted())
    assert.equal(bobNote.userId, bob!.id)
  })
})
