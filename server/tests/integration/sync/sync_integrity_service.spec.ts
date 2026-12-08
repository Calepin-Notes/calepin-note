import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import SyncIntegrityService, { type IntegrityCheckInput } from '#services/sync_integrity_service'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'

/**
 * Runs one check in a transaction, as the push service does.
 */
async function check(input: Omit<IntegrityCheckInput, 'trx' | 'live'> & { live?: boolean }) {
  const service = await app.container.make(SyncIntegrityService)
  return db.transaction((trx) => service.check({ live: true, ...input, trx }))
}

/**
 * A chain of `length` notebooks, each the child of the previous one;
 * returns their ids from the root down.
 */
async function notebookChain(userId: string, length: number): Promise<string[]> {
  const ids = Array.from({ length }, () => uuidv7())
  await NotebookFactory.merge(
    ids.map((id, index) => ({ id, userId, parentId: index === 0 ? null : ids[index - 1] }))
  ).createMany(length)
  return ids
}

test.group('SyncIntegrityService: references', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('accepts a reference to an entity of the same user, deleted ones included', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const live = await NotebookFactory.merge({ userId: user.id }).create()
    const deleted = await NotebookFactory.merge({ userId: user.id }).apply('deleted').create()

    const toLive = await check({
      ownerId: user.id,
      entity: 'notes',
      id: uuidv7(),
      values: { notebook_id: live.id },
    })
    const toDeleted = await check({
      ownerId: user.id,
      entity: 'notes',
      id: uuidv7(),
      values: { notebook_id: deleted.id },
    })

    assert.isNull(toLive)
    assert.isNull(toDeleted)
  })

  test('refuses a reference to an entity of another user', async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const aliceNotebook = await NotebookFactory.merge({ userId: alice!.id }).create()

    const problem = await check({
      ownerId: bob!.id,
      entity: 'notes',
      id: uuidv7(),
      values: { notebook_id: aliceNotebook.id },
    })

    assert.deepEqual(problem, { reason: 'invalid' })
  })

  test('refuses a missing reference, accepts a null optional one', async ({ assert }) => {
    const user = await UserFactory.create()

    const missing = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: uuidv7(),
      values: { parent_id: uuidv7() },
    })
    const root = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: uuidv7(),
      values: { parent_id: null },
    })

    assert.deepEqual(missing, { reason: 'invalid' })
    assert.isNull(root)
  })

  test('checks both ends of a note-tag link', async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const bobNote = await NoteFactory.merge({ userId: bob!.id }).create()
    const aliceTag = await TagFactory.merge({ userId: alice!.id }).create()

    const problem = await check({
      ownerId: bob!.id,
      entity: 'note_tags',
      id: uuidv7(),
      values: { note_id: bobNote.id, tag_id: aliceTag.id },
    })

    assert.deepEqual(problem, { reason: 'invalid' })
  })
})

test.group('SyncIntegrityService: notebook tree', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('refuses a notebook moved under its own descendant', async ({ assert }) => {
    const user = await UserFactory.create()
    const [root, , leaf] = await notebookChain(user.id, 3)

    const problem = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: root!,
      values: { parent_id: leaf },
    })

    assert.deepEqual(problem, { reason: 'invalid' })
  })

  test('refuses a notebook that is its own parent, existing or new', async ({ assert }) => {
    const user = await UserFactory.create()
    const existing = await NotebookFactory.merge({ userId: user.id }).create()
    const newId = uuidv7()

    const onExisting = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: existing.id,
      values: { parent_id: existing.id },
    })
    const onNew = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: newId,
      values: { parent_id: newId },
    })

    assert.deepEqual(onExisting, { reason: 'invalid' })
    assert.deepEqual(onNew, { reason: 'invalid' })
  })

  test('accepts a move elsewhere in the tree', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, middle, leaf] = await notebookChain(user.id, 3)
    const other = await NotebookFactory.merge({ userId: user.id }).create()

    const problem = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: leaf!,
      values: { parent_id: other.id },
    })
    const sibling = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: other.id,
      values: { parent_id: middle },
    })

    assert.isNull(problem)
    assert.isNull(sibling)
  })

  test('accepts 100 ancestors and refuses a deeper chain', async ({ assert }) => {
    const user = await UserFactory.create()
    const chain = await notebookChain(user.id, 101)

    const hundred = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: uuidv7(),
      values: { parent_id: chain[99] },
    })
    const hundredAndOne = await check({
      ownerId: user.id,
      entity: 'notebooks',
      id: uuidv7(),
      values: { parent_id: chain[100] },
    })

    assert.isNull(hundred)
    assert.deepEqual(hundredAndOne, { reason: 'invalid' })
  })
})

test.group('SyncIntegrityService: uniqueness', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('finds a live tag with the same name, case-insensitively', async ({ assert }) => {
    const user = await UserFactory.create()
    const existing = await TagFactory.merge({ userId: user.id, name: 'Work' }).create()

    const problem = await check({
      ownerId: user.id,
      entity: 'tags',
      id: uuidv7(),
      values: { name: 'WORK' },
    })

    assert.equal(problem?.reason, 'duplicate')
    assert.equal(problem?.reason === 'duplicate' && problem.existing.id, existing.id)
  })

  test('ignores deleted tags, the tag itself, other users and tombstones', async ({ assert }) => {
    const [user, other] = await UserFactory.createMany(2)
    await TagFactory.merge({ userId: user!.id, name: 'Old' }).apply('deleted').create()
    const itself = await TagFactory.merge({ userId: user!.id, name: 'Self' }).create()
    await TagFactory.merge({ userId: other!.id, name: 'Shared' }).create()
    await TagFactory.merge({ userId: user!.id, name: 'Taken' }).create()

    const inputs = [
      { id: uuidv7(), values: { name: 'old' } },
      { id: itself.id, values: { name: 'SELF' } },
      { id: uuidv7(), values: { name: 'Shared' } },
      { id: uuidv7(), values: { name: 'Taken' }, live: false },
    ]

    // One after the other: the checks share the test transaction.
    const results = []
    for (const input of inputs) {
      results.push(await check({ ownerId: user!.id, entity: 'tags', ...input }))
    }

    assert.deepEqual(results, [null, null, null, null])
  })

  test('finds a live link between the same note and tag', async ({ assert }) => {
    const user = await UserFactory.create()
    const link = await NoteTagFactory.merge({ userId: user.id }).create()

    const problem = await check({
      ownerId: user.id,
      entity: 'note_tags',
      id: uuidv7(),
      values: { note_id: link.noteId, tag_id: link.tagId },
    })

    assert.equal(problem?.reason === 'duplicate' && problem.existing.id, link.id)
  })

  test('a deleted link does not count as a duplicate', async ({ assert }) => {
    const user = await UserFactory.create()
    const link = await NoteTagFactory.merge({ userId: user.id }).create()
    await db.from('note_tags').where('id', link.id).update({ deleted_at: new Date() })

    const problem = await check({
      ownerId: user.id,
      entity: 'note_tags',
      id: uuidv7(),
      values: { note_id: link.noteId, tag_id: link.tagId },
    })

    assert.isNull(problem)
  })
})
