import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import SharedSlugResolver from '#services/shared_slug_resolver'
import { generatePublicSlug } from '#helpers/public_slug'
import { truncateDb } from '#tests/utils/db'
import { UserFactory } from '#database/factories/user_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'

test.group('SharedSlugResolver', (group) => {
  group.each.setup(() => truncateDb())

  test('resolves a live slug to its owner, note and row ids, and nothing else', async ({
    assert,
  }) => {
    const resolver = await app.container.make(SharedSlugResolver)
    const share = await SharedNoteFactory.create()
    await SharedNoteFactory.create()

    const resolved = await resolver.resolve(share.publicSlug)

    assert.deepEqual(resolved, {
      shareId: share.id,
      ownerId: share.userId,
      noteId: share.noteId,
    })
  })

  test('does not resolve a revoked or deleted link', async ({ assert }) => {
    const resolver = await app.container.make(SharedSlugResolver)
    const revoked = await SharedNoteFactory.apply('revoked').create()
    const deleted = await SharedNoteFactory.merge({ deletedAt: DateTime.now() }).create()

    assert.isNull(await resolver.resolve(revoked.publicSlug))
    assert.isNull(await resolver.resolve(deleted.publicSlug))
  })

  test('does not resolve the link of a deleted account', async ({ assert }) => {
    const resolver = await app.container.make(SharedSlugResolver)
    const owner = await UserFactory.apply('deleted').create()
    const share = await SharedNoteFactory.merge({ userId: owner.id }).create()

    assert.isNull(await resolver.resolve(share.publicSlug))
  })

  test('does not resolve an unknown or malformed slug', async ({ assert }) => {
    const resolver = await app.container.make(SharedSlugResolver)
    const share = await SharedNoteFactory.create()

    assert.isNull(await resolver.resolve(generatePublicSlug()))
    assert.isNull(await resolver.resolve(share.publicSlug.slice(0, 21)))
    assert.isNull(await resolver.resolve(`${share.publicSlug}=`))
    assert.isNull(await resolver.resolve(share.id))
    assert.isNull(await resolver.resolve('%'))
    assert.isNull(await resolver.resolve(undefined))
  })
})
