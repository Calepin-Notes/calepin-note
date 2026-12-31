import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import ace from '@adonisjs/core/services/ace'
import db from '@adonisjs/lucid/services/db'
import testUtils from '@adonisjs/core/services/test_utils'
import { agentActivityRetentionDays } from '@calepin/shared'
import type User from '#models/user'
import AgentsPurgeActivity from '#commands/agents_purge_activity'
import AgentActivityService from '#services/agent_activity_service'
import EntityWriteService from '#services/entity_write_service'
import { UserFactory } from '#database/factories/user_factory'
import { AgentActivityFactory } from '#database/factories/agent_activity_factory'
import { AgentTokenRevokedError } from '#exceptions/agent_errors'
import { captureBroadcasts, createAgentToken } from '#tests/utils/agents'

/** Activity rows of two users, created `ageInDays` days ago each. */
async function activityAged(ageInDays: number[]): Promise<string[]> {
  const [alice, bob] = await UserFactory.createMany(2)
  const rows = await AgentActivityFactory.merge(
    ageInDays.map((age, index) => ({
      userId: (index % 2 === 0 ? alice : bob)!.id,
      createdAt: DateTime.now().minus({ days: age }),
    }))
  ).createMany(ageInDays.length)
  return rows.map((row) => row.id)
}

async function remainingIds(): Promise<string[]> {
  const rows = await db.from('agent_activity').select('id')
  return rows.map((row) => row.id)
}

test.group('AgentActivityService', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => {
    ace.ui.switchMode('raw')
    return () => ace.ui.switchMode('normal')
  })

  test('records a call with the token name and a new sync_seq', async ({ assert }) => {
    const user = await UserFactory.create()
    const { id: tokenId } = await createAgentToken(user, { name: 'agent' })
    const writer = await app.container.make(EntityWriteService)
    const service = await app.container.make(AgentActivityService)
    const caller = { user, tokenId, tokenName: 'agent', canWrite: true }

    const [first, second] = await writer.transaction(user.id, async (trx) => [
      await service.record(trx, caller, { tool: 'list_tags', action: 'read', noteId: null }),
      await service.record(trx, caller, { tool: 'list_tags', action: 'read', noteId: null }),
    ])

    assert.deepInclude(first!.serialize(), {
      userId: user.id,
      tokenName: 'agent',
      tool: 'list_tags',
    })
    assert.isAbove(second!.syncSeq, first!.syncSeq)
  })

  test('holds a live token of the caller', async ({ assert }) => {
    const user = await UserFactory.create()
    const { id: tokenId } = await createAgentToken(user, { name: 'agent' })
    const writer = await app.container.make(EntityWriteService)
    const service = await app.container.make(AgentActivityService)

    await writer.transaction(user.id, (trx) =>
      service.holdToken(trx, { user, tokenId, tokenName: 'agent', canWrite: true })
    )

    assert.lengthOf(await db.from('auth_access_tokens').where('id', tokenId), 1)
  })

  test('refuses a token revoked since the request was authenticated', async ({ assert }) => {
    const user = await UserFactory.create()
    const { id: tokenId } = await createAgentToken(user, { name: 'agent' })
    await db.from('auth_access_tokens').where('id', tokenId).delete()
    const writer = await app.container.make(EntityWriteService)
    const service = await app.container.make(AgentActivityService)

    const error = await writer
      .transaction(user.id, (trx) =>
        service.holdToken(trx, { user, tokenId, tokenName: 'agent', canWrite: true })
      )
      .catch((caught: unknown) => caught)

    assert.instanceOf(error, AgentTokenRevokedError)
  })

  test('refuses the token of another user', async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const { id: tokenId } = await createAgentToken(alice!, { name: 'agent' })
    const writer = await app.container.make(EntityWriteService)
    const service = await app.container.make(AgentActivityService)

    const error = await writer
      .transaction(bob!.id, (trx) =>
        service.holdToken(trx, { user: bob!, tokenId, tokenName: 'agent', canWrite: true })
      )
      .catch((caught: unknown) => caught)

    assert.instanceOf(error, AgentTokenRevokedError)
  })

  test('checks a live token and refuses a foreign or revoked one', async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const { id: tokenId } = await createAgentToken(alice!, { name: 'agent' })
    const service = await app.container.make(AgentActivityService)
    const check = (user: User) =>
      db
        .transaction((trx) =>
          service.checkToken(trx, { user, tokenId, tokenName: 'agent', canWrite: false })
        )
        .catch((caught: unknown) => caught)

    const live = await check(alice!)
    const foreign = await check(bob!)
    await db.from('auth_access_tokens').where('id', tokenId).delete()
    const revoked = await check(alice!)

    assert.isUndefined(live)
    assert.instanceOf(foreign, AgentTokenRevokedError)
    assert.instanceOf(revoked, AgentTokenRevokedError)
  })

  test('announces a call on the user channel', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(AgentActivityService)
    const capture = captureBroadcasts()

    service.announce(
      { user, tokenId: 1, tokenName: 'agent', canWrite: false },
      { tool: 'read_note', action: 'read', noteId: null }
    )
    await capture.stop()

    assert.deepEqual(capture.messages, [
      {
        channel: `users/${user.id}`,
        payload: { type: 'agent_activity', action: 'read', note_id: null, token_name: 'agent' },
      },
    ])
  })

  test('purges the activity older than the window, for every user', async ({ assert }) => {
    const [old, , recent] = await activityAged([31, 400, 29])
    const service = await app.container.make(AgentActivityService)

    const deleted = await service.purgeOlderThan(30)

    assert.equal(deleted, 2)
    assert.sameMembers(await remainingIds(), [recent!])
    assert.notInclude(await remainingIds(), old)
  })

  test('the purge command keeps the retention window by default', async ({ assert }) => {
    await activityAged([agentActivityRetentionDays + 1, 1])

    const command = await ace.create(AgentsPurgeActivity, [])
    await command.exec()

    command.assertSucceeded()
    command.assertLogMatches(/Deleted 1 agent activity row/)
    assert.lengthOf(await remainingIds(), 1)
  })

  test('the purge command refuses a window below one day', async ({ assert }) => {
    await activityAged([5])

    const command = await ace.create(AgentsPurgeActivity, ['--days=0'])
    await command.exec()

    command.assertFailed()
    assert.lengthOf(await remainingIds(), 1)
  })
})
