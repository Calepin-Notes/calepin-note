import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import AccessTokenService from '#services/access_token_service'
import { AccessTokenLimitReachedError, AccessTokenNameTakenError } from '#exceptions/token_errors'
import { PlanMcpNotIncludedError } from '#exceptions/plan_errors'
import { UserFactory } from '#database/factories/user_factory'
import { usePlanEntitlements } from '#tests/utils/plans'
import { truncateDb } from '#tests/utils/db'

test.group('AccessTokenService.create', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('creates tokens without cap on the free plan', async ({ assert }) => {
    const service = await app.container.make(AccessTokenService)
    const user = await UserFactory.create()

    for (const name of ['one', 'two', 'three']) {
      await service.create(user, { name, ability: 'read' })
    }

    assert.lengthOf(await service.list(user), 3)
  })

  test('refuses a token beyond the cap of the plan', async ({ assert, cleanup }) => {
    cleanup(usePlanEntitlements({ maxAccessTokens: 2 }))
    const service = await app.container.make(AccessTokenService)
    const user = await UserFactory.create()
    await service.create(user, { name: 'one', ability: 'read' })
    await service.create(user, { name: 'two', ability: 'read' })

    const error = await service.create(user, { name: 'three', ability: 'read' }).catch((e) => e)

    assert.instanceOf(error, AccessTokenLimitReachedError)
    assert.lengthOf(await service.list(user), 2)
  })

  test('refuses any token when the plan has no MCP access', async ({ assert, cleanup }) => {
    cleanup(usePlanEntitlements({ mcpAccess: false }))
    const service = await app.container.make(AccessTokenService)
    const user = await UserFactory.create()

    const error = await service.create(user, { name: 'one', ability: 'read' }).catch((e) => e)

    assert.instanceOf(error, PlanMcpNotIncludedError)
    assert.lengthOf(await service.list(user), 0)
  })

  test('still refuses a name the account already uses', async ({ assert }) => {
    const service = await app.container.make(AccessTokenService)
    const user = await UserFactory.create()
    await service.create(user, { name: 'agent', ability: 'read' })

    const error = await service.create(user, { name: 'agent', ability: 'read' }).catch((e) => e)

    assert.instanceOf(error, AccessTokenNameTakenError)
  })
})

/**
 * Real concurrency needs real connections: no global transaction here, the
 * tables are emptied instead.
 */
test.group('AccessTokenService.create under concurrency', (group) => {
  group.each.setup(() => truncateDb())

  test('two concurrent creations at the cap leave exactly the cap', async ({ assert, cleanup }) => {
    cleanup(usePlanEntitlements({ maxAccessTokens: 2 }))
    const service = await app.container.make(AccessTokenService)
    const user = await UserFactory.create()
    await service.create(user, { name: 'one', ability: 'read' })

    const results = await Promise.allSettled([
      service.create(user, { name: 'two', ability: 'read' }),
      service.create(user, { name: 'three', ability: 'read' }),
    ])

    const rejected = results.filter((result) => result.status === 'rejected')
    assert.lengthOf(rejected, 1)
    assert.instanceOf(rejected[0]!.reason, AccessTokenLimitReachedError)
    assert.lengthOf(await service.list(user), 2)
  })
})
