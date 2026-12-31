import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { freePlan, maxAttachmentsBytesPerUser, plans } from '@calepin/shared'
import type User from '#models/user'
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

  test('an account from before the paid plan has no cap on its MCP tokens', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(PlanService)

    assert.isNull(service.maxAccessTokens(await user.refresh()))
  })

  test('the free plan allows 2 MCP tokens, the paid one any number', async ({ assert }) => {
    const free = await UserFactory.apply('cappedTokens').create()
    const pro = await UserFactory.apply('cappedTokens').apply('pro').create()
    const service = await app.container.make(PlanService)

    assert.equal(service.maxAccessTokens(free), 2)
    assert.isNull(service.maxAccessTokens(pro))
  })

  test('sets the size and storage of the images and the length of the history', async ({
    assert,
  }) => {
    const free = await UserFactory.create()
    const pro = await UserFactory.apply('pro').create()
    const service = await app.container.make(PlanService)
    const limitsOf = (user: User) => [
      service.maxAttachmentBytes(user),
      service.storageQuotaBytes(user),
      service.maxNoteRevisions(user),
    ]

    assert.deepEqual(limitsOf(free), [1024 ** 2, 50 * 1024 ** 2, 50])
    assert.deepEqual(limitsOf(pro), [10 * 1024 ** 2, 2 * 1024 ** 3, 500])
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
    const user = await UserFactory.merge({
      plan: 'pro',
      planExpiresAt: now.minus({ days: 1 }),
    }).create()
    const service = await app.container.make(PlanService)

    assert.equal(service.planOf(user), freePlan)
    assert.deepEqual(service.entitlementsOf(user), planCatalogue.free)
  })

  test('the history of the paid plan is kept 30 days after it ended', async ({ assert }) => {
    const now = DateTime.fromSeconds(clock.now())
    const endedSince = (days: number) =>
      UserFactory.merge({ plan: 'pro', planExpiresAt: now.minus({ days }) }).create()
    const service = await app.container.make(PlanService)

    assert.equal(service.maxNoteRevisions(await endedSince(29)), 500)
    assert.equal(service.maxNoteRevisions(await endedSince(30)), 50)
  })
})

test.group('PlanService: catalogue', () => {
  test('every plan has entitlements', ({ assert }) => {
    assert.sameMembers(Object.keys(planCatalogue), [...plans])
  })
})
