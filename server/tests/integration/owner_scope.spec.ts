import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import { compose } from '@adonisjs/core/helpers'
import { BaseModel, column } from '@adonisjs/lucid/orm'
import testUtils from '@adonisjs/core/services/test_utils'
import { errors as lucidErrors } from '@adonisjs/lucid'
import { withOwner } from '#models/mixins/owned'
import OwnedRepository from '#services/owned_repository'
import UnscopedOwnedQueryException from '#exceptions/unscoped_owned_query_exception'
import { UserFactory } from '#database/factories/user_factory'

/**
 * Probe model on a table that only exists for these tests: phase 1 has no
 * business entity yet, but the isolation layer must already be proven.
 */
class ProbeSchema extends BaseModel {
  static table = 'isolation_probes'
  static selfAssignPrimaryKey = true

  @column({ isPrimary: true })
  declare id: string

  @column()
  declare userId: string

  @column()
  declare label: string

  @column.dateTime()
  declare deletedAt: DateTime | null
}

class Probe extends compose(ProbeSchema, withOwner()) {
  static table = 'isolation_probes'
}

async function twoUsersWithProbe() {
  const [alice, bob] = await UserFactory.createMany(2)
  const aliceProbes = new OwnedRepository(Probe, alice!.id)
  const probe = await aliceProbes.create({ id: uuidv7(), label: 'alice secret' })
  return { alice: alice!, bob: bob!, probe }
}

test.group('Owner scope', (group) => {
  group.setup(async () => {
    await db.rawQuery(`
      CREATE TABLE IF NOT EXISTS isolation_probes (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        label text NOT NULL,
        deleted_at timestamptz NULL
      )`)
    return () => db.rawQuery('DROP TABLE IF EXISTS isolation_probes')
  })
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('rows created together all belong to the owner, whatever they claim', async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const rows = ['one', 'two'].map((label) => ({ id: uuidv7(), label, userId: bob!.id }))

    await new OwnedRepository(Probe, alice!.id).createMany(rows)

    assert.lengthOf(await new OwnedRepository(Probe, alice!.id).query(), 2)
    assert.lengthOf(await new OwnedRepository(Probe, bob!.id).query(), 0)
  })

  test('the owner reads their own entity', async ({ assert }) => {
    const { alice, probe } = await twoUsersWithProbe()

    const found = await new OwnedRepository(Probe, alice.id).find(probe.id)

    assert.equal(found?.label, 'alice secret')
  })

  test('another user cannot read it: it looks missing', async ({ assert }) => {
    const { bob, probe } = await twoUsersWithProbe()
    const bobProbes = new OwnedRepository(Probe, bob.id)

    assert.isNull(await bobProbes.find(probe.id))
    assert.lengthOf(await bobProbes.query(), 0)
    await assert.rejects(() => bobProbes.findOrFail(probe.id), lucidErrors.E_ROW_NOT_FOUND)
  })

  test('another user can neither update nor delete it', async ({ assert }) => {
    const { alice, bob, probe } = await twoUsersWithProbe()
    const bobProbes = new OwnedRepository(Probe, bob.id)

    await assert.rejects(
      () => bobProbes.update(probe.id, { label: 'hacked' }),
      lucidErrors.E_ROW_NOT_FOUND
    )
    await assert.rejects(() => bobProbes.softDelete(probe.id), lucidErrors.E_ROW_NOT_FOUND)

    const intact = await new OwnedRepository(Probe, alice.id).findOrFail(probe.id)
    assert.equal(intact.label, 'alice secret')
    assert.isNull(intact.deletedAt)
  })

  test('the owner is always taken from the repository, never from input', async ({ assert }) => {
    const { alice, bob } = await twoUsersWithProbe()
    const input = { id: uuidv7(), label: 'spoof', userId: alice.id } as {
      id: string
      label: string
    }

    const created = await new OwnedRepository(Probe, bob.id).create(input)

    assert.equal(created.userId, bob.id)
  })

  test('an update cannot move an entity to another owner', async ({ assert }) => {
    const { alice, bob, probe } = await twoUsersWithProbe()
    const input = { label: 'moved', userId: bob.id } as { label: string }

    const updated = await new OwnedRepository(Probe, alice.id).update(probe.id, input)

    assert.equal(updated.userId, alice.id)
  })

  test('unscoped reads are refused', async ({ assert }) => {
    await twoUsersWithProbe()

    await assert.rejects(() => Probe.query().exec(), UnscopedOwnedQueryException)
    await assert.rejects(() => Probe.all(), UnscopedOwnedQueryException)
    await assert.rejects(() => Probe.query().first(), UnscopedOwnedQueryException)
  })

  test('saving without an owner is refused', async ({ assert }) => {
    const probe = new Probe()
    probe.merge({ id: uuidv7(), label: 'orphan', deletedAt: null })

    await assert.rejects(() => probe.save(), UnscopedOwnedQueryException)
  })

  test('save writes a row read through the scope', async ({ assert }) => {
    const { alice, probe } = await twoUsersWithProbe()
    const aliceProbes = new OwnedRepository(Probe, alice.id)
    const row = await aliceProbes.findOrFail(probe.id)
    row.label = 'renamed'

    await aliceProbes.save(row)

    const saved = await aliceProbes.findOrFail(probe.id)
    assert.equal(saved.label, 'renamed')
  })

  test("save refuses another owner's row", async ({ assert }) => {
    const { alice, bob, probe } = await twoUsersWithProbe()
    const row = await new OwnedRepository(Probe, alice.id).findOrFail(probe.id)
    row.label = 'hacked'

    await assert.rejects(
      () => new OwnedRepository(Probe, bob.id).save(row),
      lucidErrors.E_ROW_NOT_FOUND
    )

    const intact = await new OwnedRepository(Probe, alice.id).findOrFail(probe.id)
    assert.equal(intact.label, 'alice secret')
  })

  test('idTaken tells whether an id is used, by anyone, without reading the row', async ({
    assert,
  }) => {
    const { bob, probe } = await twoUsersWithProbe()
    const bobProbes = new OwnedRepository(Probe, bob.id)

    assert.isTrue(await bobProbes.idTaken(probe.id))
    assert.isFalse(await bobProbes.idTaken(uuidv7()))
  })

  test('soft delete keeps the row', async ({ assert }) => {
    const { alice, probe } = await twoUsersWithProbe()

    await new OwnedRepository(Probe, alice.id).softDelete(probe.id)

    const row = await db.from('isolation_probes').where('id', probe.id).first()
    assert.isNotNull(row.deleted_at)
  })
})
