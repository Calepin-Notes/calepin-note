import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { activityHistoryDays, maxTaskChecksPerPage } from '@calepin/shared'
import { clockMargin } from '#helpers/task_checks'
import Note from '#models/note'
import StatsService from '#services/stats_service'
import { scopeToOwner } from '#models/mixins/owned'
import { UserFactory } from '#database/factories/user_factory'
import { NoteTaskCheckFactory } from '#database/factories/note_task_check_factory'
import { receiveTaskChecks } from '#tests/utils/stats'

const now = DateTime.fromISO('2026-06-15T12:00:00.000Z', { zone: 'utc' })
const floor = now.minus({ days: activityHistoryDays })
const hoursAgo = (hours: number) => now.minus({ hours })
const minutesAgo = (minutes: number) => now.minus({ minutes })
const cursorAt = (at: DateTime) => at.minus(clockMargin).toISO()!
const idsOf = (rows: readonly { id: string }[]) => rows.map((row) => row.id)

test.group('StatsService: task checks', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('answers the checks at the date of the device, the cursor at the reception', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const check = await NoteTaskCheckFactory.merge({
      userId: user.id,
      checkedAt: now.minus({ days: 3 }),
      createdAt: hoursAgo(1),
      count: 2,
    }).create()
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, hoursAgo(2), { now })

    assert.deepEqual(page, {
      checks: [
        { id: check.id, note_id: check.noteId, at: now.minus({ days: 3 }).toISO()!, count: 2 },
      ],
      next_since: cursorAt(hoursAgo(1)),
      has_more: false,
    })
  })

  test('answers the history floor as cursor when there is nothing', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page, { checks: [], next_since: floor.toISO()!, has_more: false })
  })

  test('leaves out the checks received before the history window', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, recent] = await receiveTaskChecks(user, [
      floor.minus({ days: 1 }),
      floor.plus({ days: 1 }),
    ])
    const service = await app.container.make(StatsService)

    const withoutSince = await service.taskChecks(user, null, { now })
    const withOldSince = await service.taskChecks(user, floor.minus({ days: 30 }), { now })

    assert.deepEqual(idsOf(withoutSince.checks), [recent!.id])
    assert.deepEqual(withOldSince, withoutSince)
  })

  test('starts at since, the check received at that instant included', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, atSince, after] = await receiveTaskChecks(user, [
      hoursAgo(3),
      hoursAgo(2),
      hoursAgo(1),
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, hoursAgo(2), { now })

    assert.deepEqual(idsOf(page.checks), [atSince!.id, after!.id])
  })

  test('echoes since as cursor when nothing was received after it', async ({ assert }) => {
    const user = await UserFactory.create()
    await receiveTaskChecks(user, [hoursAgo(3)])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, hoursAgo(1), { now })

    assert.deepEqual(page, { checks: [], next_since: hoursAgo(1).toISO()!, has_more: false })
  })

  test('a future since skips no check committed after the call', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(StatsService)
    const first = await service.taskChecks(user, now.plus({ days: 1 }), { now })
    // Stamped just before the call, by a transaction that committed after it.
    const [late] = await receiveTaskChecks(user, [now.minus({ seconds: 2 })])

    const second = await service.taskChecks(user, DateTime.fromISO(first.next_since), {
      now: now.plus({ minutes: 1 }),
    })

    assert.deepEqual(first.checks, [])
    assert.deepEqual(idsOf(second.checks), [late!.id])
  })

  test('orders the checks of several notes by reception', async ({ assert }) => {
    const user = await UserFactory.create()
    const [late] = await receiveTaskChecks(user, [hoursAgo(1)])
    const [early, middle] = await receiveTaskChecks(user, [hoursAgo(3), hoursAgo(2)])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(idsOf(page.checks), [early!.id, middle!.id, late!.id])
  })

  test('answers one page at a time', async ({ assert }) => {
    const user = await UserFactory.create()
    const [first, second, third] = await receiveTaskChecks(user, [
      hoursAgo(4),
      hoursAgo(3),
      hoursAgo(2),
    ])
    const service = await app.container.make(StatsService)

    const firstPage = await service.taskChecks(user, null, { now, pageSize: 2 })
    const secondPage = await service.taskChecks(user, DateTime.fromISO(firstPage.next_since), {
      now,
      pageSize: 2,
    })

    assert.deepEqual(idsOf(firstPage.checks), [first!.id, second!.id])
    assert.equal(firstPage.next_since, hoursAgo(3).toISO()!)
    assert.isTrue(firstPage.has_more)
    assert.deepEqual(idsOf(secondPage.checks), [second!.id, third!.id])
    assert.equal(secondPage.next_since, cursorAt(hoursAgo(2)))
    assert.isFalse(secondPage.has_more)
  })

  test('skips no check when a page ends between two of the same instant', async ({ assert }) => {
    const user = await UserFactory.create()
    const received = await receiveTaskChecks(user, [
      hoursAgo(4),
      hoursAgo(3),
      hoursAgo(3),
      hoursAgo(2),
    ])
    const service = await app.container.make(StatsService)
    const ask = (since: DateTime) => service.taskChecks(user, since, { now, pageSize: 2 })

    const first = await ask(hoursAgo(5))
    const second = await ask(DateTime.fromISO(first.next_since))
    const third = await ask(DateTime.fromISO(second.next_since))

    assert.deepEqual([first.has_more, second.has_more, third.has_more], [true, true, false])
    const seen = [first, second, third].flatMap((page) => idsOf(page.checks))
    assert.deepEqual([...new Set(seen)].sort(), idsOf(received).sort())
  })

  test('answers a check stamped before a cursor already handed out', async ({ assert }) => {
    const user = await UserFactory.create()
    await receiveTaskChecks(user, [minutesAgo(10)])
    const service = await app.container.make(StatsService)
    const first = await service.taskChecks(user, null, { now })
    // Written after that answer, by an instance three minutes behind.
    const [late] = await receiveTaskChecks(user, [minutesAgo(13)])

    const second = await service.taskChecks(user, DateTime.fromISO(first.next_since), { now })

    assert.include(idsOf(second.checks), late!.id)
  })

  test('reads every page and ends when the margin holds more than a page', async ({ assert }) => {
    const user = await UserFactory.create()
    const received = await receiveTaskChecks(
      user,
      [1, 2, 3, 4, 5, 6, 7].map((seconds) => minutesAgo(10).plus({ seconds }))
    )
    const service = await app.container.make(StatsService)
    /** One refresh of the client: page after page until `has_more` is false. */
    const refresh = async (cursor: DateTime | null) => {
      const seen: string[] = []
      let since = cursor
      for (let call = 1; call <= 10; call += 1) {
        const page = await service.taskChecks(user, since, { now, pageSize: 2 })
        seen.push(...idsOf(page.checks))
        since = DateTime.fromISO(page.next_since)
        if (!page.has_more) return { seen: [...new Set(seen)], since }
      }
      throw new Error('The pages never end')
    }

    const first = await refresh(null)
    const second = await refresh(first.since)

    assert.deepEqual(first.seen, idsOf(received))
    assert.equal(second.since.toMillis(), first.since.toMillis())
  })

  test('forgets the checks of a purged note', async ({ assert }) => {
    const user = await UserFactory.create()
    const [purged] = await receiveTaskChecks(user, [hoursAgo(2)])
    const [kept] = await receiveTaskChecks(user, [hoursAgo(1)])
    await scopeToOwner(Note.query(), user.id).where('id', purged!.noteId).delete()
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(idsOf(page.checks), [kept!.id])
  })

  test("never answers another user's checks", async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await receiveTaskChecks(alice!, [hoursAgo(1)])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(bob!, null, { now })

    assert.deepEqual(page.checks, [])
  })

  test('uses the current time and the shared page size by default', async ({ assert }) => {
    const user = await UserFactory.create()
    const [check] = await receiveTaskChecks(user, [DateTime.now().minus({ hours: 1 })])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null)

    assert.deepEqual(idsOf(page.checks), [check!.id])
    assert.isAbove(maxTaskChecksPerPage, 1)
  })
})
