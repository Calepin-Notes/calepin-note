import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import { publicSlugPattern } from '@calepin/shared'
import NoteShareService from '#services/note_share_service'
import RealtimeService from '#services/realtime_service'
import { NoteNotFoundError } from '#exceptions/note_errors'
import { truncateDb } from '#tests/utils/db'
import { RecordingRealtime } from '#tests/utils/realtime'
import { shareRows } from '#tests/utils/shares'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'

test.group('NoteShareService', (group) => {
  let realtime: RecordingRealtime

  group.each.setup(async () => {
    await truncateDb()
    realtime = new RecordingRealtime()
    app.container.swap(RealtimeService, () => realtime)
    return () => app.container.restore(RealtimeService)
  })

  test('share creates a live link with a server-made id and slug', async ({ assert }) => {
    const service = await app.container.make(NoteShareService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const { share, created } = await service.share(user, note.id)

    assert.isTrue(created)
    assert.equal(share.userId, user.id)
    assert.equal(share.noteId, note.id)
    assert.match(share.publicSlug, publicSlugPattern)
    assert.isNull(share.revokedAt)
    assert.isNull(share.deletedAt)
    assert.equal(share.revision, 1)
    assert.isAbove(share.syncSeq, note.syncSeq)
  })

  test('share answers the existing link of a note already shared', async ({ assert }) => {
    const service = await app.container.make(NoteShareService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const first = await service.share(user, note.id)

    const second = await service.share(user, note.id)

    assert.isFalse(second.created)
    assert.equal(second.share.id, first.share.id)
    assert.equal(second.share.publicSlug, first.share.publicSlug)
    assert.equal(second.share.syncSeq, first.share.syncSeq)
    assert.lengthOf(await shareRows(note.id), 1)
  })

  test('two concurrent shares of a note leave one link', async ({ assert }) => {
    const service = await app.container.make(NoteShareService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()

    const results = await Promise.all([service.share(user, note.id), service.share(user, note.id)])

    assert.lengthOf(await shareRows(note.id), 1)
    assert.equal(results[0].share.id, results[1].share.id)
    assert.sameMembers(
      results.map((result) => result.created),
      [true, false]
    )
  })

  test('share after a revocation creates a new row with a new slug', async ({ assert }) => {
    const service = await app.container.make(NoteShareService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const first = await service.share(user, note.id)
    await service.revoke(user, note.id)

    const second = await service.share(user, note.id)

    assert.isTrue(second.created)
    assert.notEqual(second.share.id, first.share.id)
    assert.notEqual(second.share.publicSlug, first.share.publicSlug)
    const rows = await shareRows(note.id)
    assert.lengthOf(rows, 2)
    assert.isNotNull(rows[0]!.revoked_at)
    assert.isNull(rows[1]!.revoked_at)
  })

  test('revoke sets revoked_at with a new revision and a new sync_seq', async ({ assert }) => {
    const service = await app.container.make(NoteShareService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const { share } = await service.share(user, note.id)

    const revoked = await service.revoke(user, note.id)

    assert.isTrue(revoked)
    const [row] = await shareRows(note.id)
    assert.isNotNull(row!.revoked_at)
    assert.isNull(row!.deleted_at)
    assert.equal(row!.revision, 2)
    assert.isAbove(Number(row!.sync_seq), share.syncSeq)
  })

  test('revoke changes nothing when the note is not shared', async ({ assert }) => {
    const service = await app.container.make(NoteShareService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const old = await SharedNoteFactory.apply('revoked')
      .merge({ userId: user.id, noteId: note.id })
      .create()

    const revoked = await service.revoke(user, note.id)

    assert.isFalse(revoked)
    const [row] = await shareRows(note.id)
    assert.equal(row!.revision, old.revision)
    assert.equal(Number(row!.sync_seq), old.syncSeq)
    assert.lengthOf(realtime.sent, 0)
  })

  test('share and revoke refuse a missing, foreign or deleted note, share a trashed one', async ({
    assert,
  }) => {
    const service = await app.container.make(NoteShareService)
    const [alice, bob] = await UserFactory.createMany(2)
    const foreign = await NoteFactory.merge({ userId: alice!.id }).create()
    const deleted = await NoteFactory.apply('deleted').merge({ userId: bob!.id }).create()
    const trashed = await NoteFactory.apply('trashed').merge({ userId: bob!.id }).create()
    await SharedNoteFactory.merge({ userId: alice!.id, noteId: foreign.id }).create()
    const before = await shareRows(foreign.id)

    for (const noteId of [uuidv7(), foreign.id, deleted.id]) {
      await assert.rejects(() => service.share(bob!, noteId), NoteNotFoundError)
      await assert.rejects(() => service.revoke(bob!, noteId), NoteNotFoundError)
    }
    await assert.rejects(() => service.share(bob!, trashed.id), NoteNotFoundError)
    assert.isFalse(await service.revoke(bob!, trashed.id))

    assert.deepEqual(await shareRows(foreign.id), before)
    const total = await db.from('shared_notes').count('* as total')
    assert.equal(Number(total[0].total), 1)
    assert.lengthOf(realtime.sent, 0)
  })

  test('a write sends the changed signal to the owner, with the origin tab', async ({ assert }) => {
    const service = await app.container.make(NoteShareService)
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const origin = uuidv7()

    await service.share(user, note.id, origin)
    await service.share(user, note.id, origin)
    await service.revoke(user, note.id)

    assert.deepEqual(realtime.sent, [
      { userId: user.id, message: { type: 'changed', origin } },
      { userId: user.id, message: { type: 'changed' } },
    ])
  })
})

test.group('shared_notes constraints', (group) => {
  group.each.setup(() => truncateDb())

  test('a note cannot hold two live links', async ({ assert }) => {
    const share = await SharedNoteFactory.create()

    const error = await SharedNoteFactory.merge({ userId: share.userId, noteId: share.noteId })
      .create()
      .catch((caught: { code?: string; constraint?: string }) => caught)

    assert.containsSubset(error, { code: '23505', constraint: 'shared_notes_live_note_unique' })
  })

  test('a slug outside the shared pattern is refused by a CHECK', async ({ assert }) => {
    const error = await SharedNoteFactory.merge({ publicSlug: 'short' })
      .create()
      .catch((caught: { code?: string; constraint?: string }) => caught)

    assert.containsSubset(error, { code: '23514', constraint: 'shared_notes_public_slug_check' })
  })

  test('links go with their note and their account', async ({ assert }) => {
    const [one, two] = await SharedNoteFactory.createMany(2)

    await db.from('notes').where('id', one!.noteId).delete()
    await db.from('users').where('id', two!.userId).delete()

    assert.lengthOf(await db.from('shared_notes').select('id'), 0)
  })
})
