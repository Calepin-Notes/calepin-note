import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import Note from '#models/note'
import type User from '#models/user'
import SyncPullService from '#services/sync_pull_service'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'

/**
 * Commits made by another connection while a pull is between two table
 * reads (notebooks are read before notes). Lucid hooks cannot be removed,
 * so the hook is armed for a single fetch.
 */
let concurrentOwner: User | null = null
Note.before('fetch', async () => {
  const owner = concurrentOwner
  if (!owner) return
  concurrentOwner = null
  const notebook = await NotebookFactory.merge({ userId: owner.id }).create()
  await NoteFactory.merge({ userId: owner.id, notebookId: notebook.id }).create()
})

// Runs in the functional suite: the concurrent writes must really commit,
// which a global test transaction would prevent.
test.group('Sync pull consistency', (group) => {
  setupHttpGroup(group)

  test('a change committed during a pull is never skipped by next_seq', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(SyncPullService)
    concurrentOwner = user

    const page = await service.pull(user, { since: 0, limit: 100 })
    const next = await service.pull(user, { since: page.nextSeq, limit: 100 })

    const seen = [...page.changes, ...next.changes].map((change) => change.entity)
    assert.sameMembers(seen, ['notebooks', 'notes'])
  })
})
