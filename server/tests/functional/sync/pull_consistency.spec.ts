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
 * Hook committing a notebook and a note of `owner` from another connection
 * on the next fetch of notes only, i.e. while a pull is between two table
 * reads (notebooks are read before notes).
 */
function commitOnceDuringNextNoteFetch(owner: User) {
  let armed = true
  return async () => {
    if (!armed) return
    armed = false
    const notebook = await NotebookFactory.merge({ userId: owner.id }).create()
    await NoteFactory.merge({ userId: owner.id, notebookId: notebook.id }).create()
  }
}

// Runs in the functional suite: the concurrent writes must really commit,
// which a global test transaction would prevent.
function fetchHookCount(): number {
  return Note.$hooks.all().get('before:fetch')?.size ?? 0
}

test.group('Sync pull consistency', (group) => {
  setupHttpGroup(group)
  let baselineHooks = 0
  group.setup(() => {
    // Booting registers the model's own hooks (owner scope guard).
    Note.boot()
    baselineHooks = fetchHookCount()
  })

  test('a change committed during a pull is never skipped by next_seq', async ({
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(SyncPullService)
    const hook = commitOnceDuringNextNoteFetch(user)
    Note.before('fetch', hook)
    // Lucid has no public removal: the hooks collection of the model does.
    cleanup(() => {
      Note.$hooks.remove('before:fetch', hook)
    })

    const page = await service.pull(user, { since: 0, limit: 100 })
    const next = await service.pull(user, { since: page.nextSeq, limit: 100 })

    const seen = [...page.changes, ...next.changes].map((change) => change.entity)
    assert.sameMembers(seen, ['notebooks', 'notes'])
  })

  test('the injected hook does not outlive its test', async ({ assert }) => {
    assert.equal(fetchHookCount(), baselineHooks)
  })
})
