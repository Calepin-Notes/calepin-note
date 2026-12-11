import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import type { SharedNoteResponse, SyncPullResponse } from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { mutation, pullAs, pushAs } from '#tests/utils/sync'
import { shareAs, unshareAs } from '#tests/utils/shares'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'

function shareChanges(body: SyncPullResponse) {
  return body.changes.filter((change) => (change.entity as string) === 'shared_notes')
}

test.group('Shared notes in the sync', (group) => {
  setupHttpGroup(group)

  test('are pulled with include_shares, after their note, in the wire shape', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const shared = await shareAs(client, user, note.id)
    const created = shared.body() as SharedNoteResponse

    const response = await pullAs(client, user, { include_shares: true })

    const { changes } = response.body() as SyncPullResponse
    assert.deepEqual(changes.map((change) => [change.entity, change.data.id]).slice(-2), [
      ['notes', note.id],
      ['shared_notes', created.share.id],
    ])
    assert.deepEqual(changes.at(-1)!.data, created.share)
  })

  test('are left out when the client does not ask for them', async ({ client, assert }) => {
    const user = await UserFactory.create()
    await SharedNoteFactory.merge({ userId: user.id }).create()

    const response = await pullAs(client, user, { include_attachments: true })

    assert.lengthOf(shareChanges(response.body() as SyncPullResponse), 0)
  })

  test('come back from since=0 for a client that first pulled without the flag', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const share = await SharedNoteFactory.merge({ userId: user.id }).create()
    await NoteFactory.merge({ userId: user.id }).create()
    const firstPull = await pullAs(client, user)
    const without = firstPull.body() as SyncPullResponse

    const resumed = await pullAs(client, user, { since: without.next_seq, include_shares: true })
    const fromStart = await pullAs(client, user, { since: 0, include_shares: true })

    assert.lengthOf((resumed.body() as SyncPullResponse).changes, 0)
    const ids = shareChanges(fromStart.body() as SyncPullResponse).map((change) => change.data.id)
    assert.deepEqual(ids, [share.id])
  })

  test('are never pulled by another user', async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await SharedNoteFactory.merge({ userId: alice!.id }).create()
    const own = await SharedNoteFactory.merge({ userId: bob!.id }).create()

    const response = await pullAs(client, bob!, { include_shares: true })

    const shares = shareChanges(response.body() as SyncPullResponse)
    assert.deepEqual(
      shares.map((change) => change.data.id),
      [own.id]
    )
    assert.notInclude(response.text(), alice!.id)
  })

  test('show a revocation to the other devices', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    await shareAs(client, user, note.id)
    const firstPull = await pullAs(client, user, { include_shares: true })
    const before = firstPull.body() as SyncPullResponse
    await unshareAs(client, user, note.id)

    const after = await pullAs(client, user, { since: before.next_seq, include_shares: true })

    const { changes } = after.body() as SyncPullResponse
    assert.lengthOf(changes, 1)
    assert.equal(changes[0]!.entity as string, 'shared_notes')
    assert.isString((changes[0]!.data as { revoked_at?: unknown }).revoked_at)
    assert.equal(changes[0]!.data.revision, 2)
  })

  test('cannot be pushed by a client', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const id = uuidv7()

    const response = await pushAs(client, user, [
      mutation({
        entity: 'shared_notes' as never,
        id,
        data: { note_id: note.id, public_slug: 'AAAAAAAAAAAAAAAAAAAAAA', revoked_at: null },
      }),
    ])

    response.assertStatus(422)
    assert.lengthOf(await db.from('shared_notes').select('id'), 0)
  })

  test('refuses a malformed include_shares flag', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await pullAs(client, user, { include_shares: 'maybe' as never })

    response.assertStatus(422)
  })
})
