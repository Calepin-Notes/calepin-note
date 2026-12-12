import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { freePlan, maxAttachmentsBytesPerUser, plans } from '@calepin/shared'
import PlanService from '#services/plan_service'
import { planCatalogue } from '#constants/plans'
import { UserFactory } from '#database/factories/user_factory'
import { useFakeClock } from '#tests/utils/two_factor'

test.group('PlanService: free plan', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('a new account is on the free plan', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(PlanService)

    assert.equal(service.planOf(user), freePlan)
  })

  test('the free plan includes the MCP server', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(PlanService)

    assert.isTrue(service.canUseMcp(user))
  })

  test('the free plan does not cap the number of MCP tokens', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(PlanService)

    assert.isNull(service.maxAccessTokens(user))
  })

  test('the free plan keeps the 50 MB attachment quota', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(PlanService)

    assert.equal(service.storageQuotaBytes(user), maxAttachmentsBytesPerUser)
  })

  test('the free plan keeps the per-account rate limits of version 1', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(PlanService)

    assert.deepEqual(service.rateLimitsOf(user), {
      mcpPerMinute: 120,
      syncPushPerMinute: 120,
      syncPullPerMinute: 600,
      tokenCreationsPerHour: 30,
    })
  })

  test('entitlementsOf answers the catalogue row of the plan', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(PlanService)

    assert.deepEqual(service.entitlementsOf(user), planCatalogue.free)
  })
})

test.group('PlanService: expiry', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  const clock = useFakeClock(group)

  test('an account whose plan expired gets the free plan', async ({ assert }) => {
    const now = DateTime.fromSeconds(clock.now())
    const user = await UserFactory.merge({ planExpiresAt: now.minus({ days: 1 }) }).create()
    const service = await app.container.make(PlanService)

    assert.equal(service.planOf(user), freePlan)
    assert.deepEqual(service.entitlementsOf(user), planCatalogue.free)
  })
})

test.group('PlanService: catalogue', () => {
  test('every plan has entitlements', ({ assert }) => {
    assert.sameMembers(Object.keys(planCatalogue), [...plans])
  })
})
