import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import app from '@adonisjs/core/services/app'
import testUtils from '@adonisjs/core/services/test_utils'
import { activityHistoryDays, maxTaskChecksPerPage, type RevisionAuthor } from '@calepin/shared'
import { clockMargin } from '#helpers/task_checks'
import StatsService from '#services/stats_service'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { writeHistory } from '#tests/utils/stats'

const now = DateTime.fromISO('2026-06-15T12:00:00.000Z', { zone: 'utc' })
const floor = now.minus({ days: activityHistoryDays })
const hoursAgo = (hours: number) => now.minus({ hours })
const minutesAgo = (minutes: number) => now.minus({ minutes })
const cursorAt = (at: DateTime) => at.minus(clockMargin).toISO()!
const agent: RevisionAuthor = { kind: 'token', name: 'Agent token' }

test.group('StatsService: task checks', (group) => {
  group.each.setup(() => testUtils.db().withGlobalTransaction())

  test('counts the tasks checked by each revision of a note', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, second, third] = await writeHistory(user, [
      { at: hoursAgo(3), body: '- [ ] one\n- [ ] two\n- [ ] three' },
      { at: hoursAgo(2), body: '- [x] one\n- [ ] two\n- [ ] three' },
      { at: hoursAgo(1), body: '- [x] one\n- [x] two\n- [X] three' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page, {
      checks: [
        { id: second!.id, at: hoursAgo(2).toISO()!, count: 1 },
        { id: third!.id, at: hoursAgo(1).toISO()!, count: 2 },
      ],
      next_since: cursorAt(hoursAgo(1)),
      has_more: false,
    })
  })

  test('counts nothing for the oldest kept revision of a note', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [{ at: hoursAgo(1), body: '- [x] already done' }])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page.checks, [])
    assert.equal(page.next_since, cursorAt(hoursAgo(1)))
  })

  test('counts a task checked after an empty body', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, checked] = await writeHistory(user, [
      { at: hoursAgo(2), body: '' },
      { at: hoursAgo(1), body: '- [x] added done' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page.checks, [{ id: checked!.id, at: hoursAgo(1).toISO()!, count: 1 }])
  })

  test('gives no event when a task is unchecked', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: hoursAgo(2), body: '- [x] one\n- [x] two' },
      { at: hoursAgo(1), body: '- [ ] one\n- [x] two' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page.checks, [])
  })

  test('ignores tasks inside a code fence', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: hoursAgo(2), body: '```\n- [ ] sample\n```' },
      { at: hoursAgo(1), body: '```\n- [x] sample\n```' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page.checks, [])
  })

  test('gives no event for a task checked by an agent', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: hoursAgo(2), body: '- [ ] one' },
      { at: hoursAgo(1), body: '- [x] one', author: agent },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page.checks, [])
    assert.equal(page.next_since, cursorAt(hoursAgo(1)))
  })

  test('compares a user revision with the agent revision before it', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, , third] = await writeHistory(user, [
      { at: hoursAgo(3), body: '- [ ] one\n- [ ] two\n- [ ] three' },
      { at: hoursAgo(2), body: '- [x] one\n- [x] two\n- [ ] three', author: agent },
      { at: hoursAgo(1), body: '- [x] one\n- [x] two\n- [x] three' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page.checks, [{ id: third!.id, at: hoursAgo(1).toISO()!, count: 1 }])
  })

  test('counts agent revisions in the page scanned and in the cursor', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: hoursAgo(4), body: '- [ ] one' },
      { at: hoursAgo(3), body: '- [x] one', author: agent },
      { at: hoursAgo(2), body: '- [x] one\nmore', author: agent },
      { at: hoursAgo(1), body: '- [x] one\nmore\n- [x] two' },
    ])
    const service = await app.container.make(StatsService)

    const first = await service.taskChecks(user, null, { now, pageSize: 3 })
    const second = await service.taskChecks(user, DateTime.fromISO(first.next_since), { now })

    assert.deepEqual(first, { checks: [], next_since: hoursAgo(2).toISO()!, has_more: true })
    assert.deepEqual(
      second.checks.map((check) => check.count),
      [1]
    )
  })

  test('compares each revision with the previous one of the same note only', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: hoursAgo(4), body: '- [ ] shared text' },
      { at: hoursAgo(2), body: '- [ ] shared text\nmore' },
    ])
    const [, checked] = await writeHistory(user, [
      { at: hoursAgo(5), body: '- [ ] shared text' },
      { at: hoursAgo(1), body: '- [x] shared text' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(
      page.checks.map((check) => [check.id, check.count]),
      [[checked!.id, 1]]
    )
  })

  test('uses a previous revision older than the lower bound', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, checked] = await writeHistory(user, [
      { at: floor.minus({ days: 10 }), body: '- [x] old\n- [ ] new' },
      { at: hoursAgo(1), body: '- [x] old\n- [x] new' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, hoursAgo(2), { now })

    assert.deepEqual(page.checks, [{ id: checked!.id, at: hoursAgo(1).toISO()!, count: 1 }])
  })

  test('leaves out revisions older than the history window', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, , recent] = await writeHistory(user, [
      { at: floor.minus({ days: 2 }), body: '- [ ] one\n- [ ] two' },
      { at: floor.minus({ days: 1 }), body: '- [x] one\n- [ ] two' },
      { at: floor.plus({ days: 1 }), body: '- [x] one\n- [x] two' },
    ])
    const service = await app.container.make(StatsService)

    const withoutSince = await service.taskChecks(user, null, { now })
    const withOldSince = await service.taskChecks(user, floor.minus({ days: 30 }), { now })

    assert.deepEqual(
      withoutSince.checks.map((check) => check.id),
      [recent!.id]
    )
    assert.deepEqual(withOldSince, withoutSince)
  })

  test('answers the history floor as cursor when there is no revision', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(page, { checks: [], next_since: floor.toISO()!, has_more: false })
  })

  test('starts at since, the revision written at that instant included', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, , atSince, after] = await writeHistory(user, [
      { at: hoursAgo(4), body: '- [ ] a\n- [ ] b\n- [ ] c' },
      { at: hoursAgo(3), body: '- [x] a\n- [ ] b\n- [ ] c' },
      { at: hoursAgo(2), body: '- [x] a\n- [x] b\n- [ ] c' },
      { at: hoursAgo(1), body: '- [x] a\n- [x] b\n- [x] c' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, hoursAgo(2), { now })

    assert.deepEqual(
      page.checks.map((check) => check.id),
      [atSince!.id, after!.id]
    )
  })

  test('echoes since as cursor when nothing was written after it', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: hoursAgo(4), body: '- [ ] a' },
      { at: hoursAgo(3), body: '- [x] a' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, hoursAgo(1), { now })

    assert.deepEqual(page, { checks: [], next_since: hoursAgo(1).toISO()!, has_more: false })
  })

  test('a future since skips no revision committed after the call', async ({ assert }) => {
    const user = await UserFactory.create()
    const service = await app.container.make(StatsService)
    const first = await service.taskChecks(user, now.plus({ days: 1 }), { now })
    // Stamped just before the call, by a transaction that committed after it.
    const [, late] = await writeHistory(user, [
      { at: hoursAgo(1), body: '- [ ] a' },
      { at: now.minus({ seconds: 2 }), body: '- [x] a' },
    ])

    const second = await service.taskChecks(user, DateTime.fromISO(first.next_since), {
      now: now.plus({ minutes: 1 }),
    })

    assert.deepEqual(first.checks, [])
    assert.deepEqual(
      second.checks.map((check) => check.id),
      [late!.id]
    )
  })

  test('orders the events of several notes by time', async ({ assert }) => {
    const user = await UserFactory.create()
    const [, late] = await writeHistory(user, [
      { at: hoursAgo(6), body: '- [ ] late' },
      { at: hoursAgo(1), body: '- [x] late' },
    ])
    const [, early, middle] = await writeHistory(user, [
      { at: hoursAgo(5), body: '- [ ] early\n- [ ] middle' },
      { at: hoursAgo(3), body: '- [x] early\n- [ ] middle' },
      { at: hoursAgo(2), body: '- [x] early\n- [x] middle' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(
      page.checks.map((check) => check.id),
      [early!.id, middle!.id, late!.id]
    )
  })

  test('scans one page of revisions at a time, whether they checked tasks or not', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const [, first, , last] = await writeHistory(user, [
      { at: hoursAgo(5), body: '- [ ] a\n- [ ] b' },
      { at: hoursAgo(4), body: '- [x] a\n- [ ] b' },
      { at: hoursAgo(3), body: '- [x] a\n- [ ] b\ntext' },
      { at: hoursAgo(2), body: '- [x] a\n- [x] b\ntext' },
    ])
    const service = await app.container.make(StatsService)

    const firstPage = await service.taskChecks(user, null, { now, pageSize: 3 })
    const secondPage = await service.taskChecks(user, DateTime.fromISO(firstPage.next_since), {
      now,
      pageSize: 3,
    })

    assert.deepEqual(firstPage, {
      checks: [{ id: first!.id, at: hoursAgo(4).toISO()!, count: 1 }],
      next_since: hoursAgo(3).toISO()!,
      has_more: true,
    })
    assert.deepEqual(secondPage, {
      checks: [{ id: last!.id, at: hoursAgo(2).toISO()!, count: 1 }],
      next_since: cursorAt(hoursAgo(2)),
      has_more: false,
    })
  })

  test('reports no more when the revisions fill the page exactly', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: hoursAgo(2), body: '- [ ] a' },
      { at: hoursAgo(1), body: '- [x] a' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now, pageSize: 2 })

    assert.isFalse(page.has_more)
    assert.lengthOf(page.checks, 1)
  })

  test('skips no revision when a page ends between two of the same instant', async ({ assert }) => {
    const user = await UserFactory.create()
    const instants = [hoursAgo(4), hoursAgo(3), hoursAgo(3), hoursAgo(2)]
    const histories = await Promise.all(
      instants.map((at) =>
        writeHistory(user, [
          { at: hoursAgo(10), body: '- [ ] task' },
          { at, body: '- [x] task' },
        ])
      )
    )
    const expected = histories.map((history) => history[1]!.id).sort()
    const service = await app.container.make(StatsService)
    const ask = (since: DateTime) => service.taskChecks(user, since, { now, pageSize: 2 })

    const first = await ask(hoursAgo(5))
    const second = await ask(DateTime.fromISO(first.next_since))
    const third = await ask(DateTime.fromISO(second.next_since))

    assert.deepEqual([first.has_more, second.has_more, third.has_more], [true, true, false])
    assert.equal(first.next_since, hoursAgo(3).toISO()!)
    const seen = [first, second, third].flatMap((page) => page.checks.map((check) => check.id))
    assert.deepEqual([...new Set(seen)].sort(), expected)
    assert.isAbove(seen.length, expected.length)
  })

  test('counts a revision stamped before a cursor already handed out', async ({ assert }) => {
    const user = await UserFactory.create()
    await writeHistory(user, [
      { at: hoursAgo(2), body: '- [ ] a' },
      { at: minutesAgo(10), body: '- [x] a' },
    ])
    const service = await app.container.make(StatsService)
    const first = await service.taskChecks(user, null, { now })
    // Written after that answer, by an instance three minutes behind.
    const [, late] = await writeHistory(user, [
      { at: hoursAgo(1), body: '- [ ] b' },
      { at: minutesAgo(13), body: '- [x] b' },
    ])

    const second = await service.taskChecks(user, DateTime.fromISO(first.next_since), { now })

    assert.include(
      second.checks.map((check) => check.id),
      late!.id
    )
  })

  test('counts each task once when a note is written again with an earlier date', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).create()
    const steps = [
      { at: hoursAgo(2), body: '- [ ] a\n- [ ] b' },
      { at: minutesAgo(10), body: '- [x] a\n- [ ] b' },
      { at: minutesAgo(13), body: '- [x] a\n- [x] b' },
    ]
    const written = await writeHistory(user, steps.slice(0, 2), note.id)
    const service = await app.container.make(StatsService)
    const first = await service.taskChecks(user, null, { now })
    const late = await NoteRevisionFactory.merge({
      userId: user.id,
      noteId: note.id,
      revision: 3,
      body: steps[2]!.body,
      createdAt: steps[2]!.at,
    }).create()

    const second = await service.taskChecks(user, DateTime.fromISO(first.next_since), { now })

    // Stored by id, as the client does.
    const stored = new Map([...first.checks, ...second.checks].map(({ id, count }) => [id, count]))
    assert.deepEqual(Object.fromEntries(stored), { [written[1]!.id]: 1, [late.id]: 1 })
  })

  test('reads every page and ends when the margin holds more than a page', async ({ assert }) => {
    const user = await UserFactory.create()
    const history = await writeHistory(user, [
      { at: hoursAgo(1), body: '' },
      ...[1, 2, 3, 4, 5, 6, 7].map((checked) => ({
        at: minutesAgo(10).plus({ seconds: checked }),
        body: '- [x] task\n'.repeat(checked),
      })),
    ])
    const expected = history.slice(1).map((revision) => revision.id)
    const service = await app.container.make(StatsService)
    /** One refresh of the client: page after page until `has_more` is false. */
    const refresh = async (cursor: DateTime | null) => {
      const seen: string[] = []
      let since = cursor
      for (let call = 1; call <= 10; call += 1) {
        const page = await service.taskChecks(user, since, { now, pageSize: 2 })
        seen.push(...page.checks.map((check) => check.id))
        since = DateTime.fromISO(page.next_since)
        if (!page.has_more) return { seen: [...new Set(seen)], since }
      }
      throw new Error('The pages never end')
    }

    const first = await refresh(null)
    const second = await refresh(first.since)

    assert.deepEqual(first.seen, expected)
    assert.deepEqual(second.seen, expected)
    assert.equal(second.since.toMillis(), first.since.toMillis())
  })

  test("never answers another user's revisions read again by the margin", async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const [, own] = await writeHistory(alice!, [
      { at: hoursAgo(2), body: '- [ ] a' },
      { at: minutesAgo(10), body: '- [x] a' },
    ])
    const service = await app.container.make(StatsService)
    const first = await service.taskChecks(alice!, null, { now })
    await writeHistory(bob!, [
      { at: hoursAgo(1), body: '- [ ] b' },
      { at: minutesAgo(12), body: '- [x] b' },
    ])

    const second = await service.taskChecks(alice!, DateTime.fromISO(first.next_since), { now })

    assert.deepEqual(
      second.checks.map((check) => check.id),
      [own!.id]
    )
  })

  test('answers the last revision again on the next call, nothing older than the margin', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const [, , last] = await writeHistory(user, [
      { at: hoursAgo(3), body: '- [ ] a\n- [ ] b' },
      { at: hoursAgo(2), body: '- [x] a\n- [ ] b' },
      { at: hoursAgo(1), body: '- [x] a\n- [x] b' },
    ])
    const service = await app.container.make(StatsService)
    const page = await service.taskChecks(user, null, { now })

    const again = await service.taskChecks(user, DateTime.fromISO(page.next_since), { now })

    assert.deepEqual(
      again.checks.map((check) => check.id),
      [last!.id]
    )
    assert.equal(again.next_since, page.next_since)
  })

  test('still counts the revisions of a deleted note', async ({ assert }) => {
    const user = await UserFactory.create()
    const note = await NoteFactory.merge({ userId: user.id }).apply('deleted').create()
    const steps = [
      { at: hoursAgo(2), body: '- [ ] a' },
      { at: hoursAgo(1), body: '- [x] a' },
    ]
    const [, checked] = await writeHistory(user, steps, note.id)
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null, { now })

    assert.deepEqual(
      page.checks.map((check) => check.id),
      [checked!.id]
    )
  })

  test("never counts another user's revisions", async ({ assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    await writeHistory(alice!, [
      { at: hoursAgo(2), body: '- [ ] a' },
      { at: hoursAgo(1), body: '- [x] a' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(bob!, null, { now })

    assert.deepEqual(page, { checks: [], next_since: floor.toISO()!, has_more: false })
  })

  test('uses the current time and the shared page size by default', async ({ assert }) => {
    const user = await UserFactory.create()
    const at = DateTime.now().minus({ minutes: 5 })
    const [, checked] = await writeHistory(user, [
      { at: at.minus({ minutes: 5 }), body: '- [ ] a' },
      { at, body: '- [x] a' },
      { at: DateTime.now().minus({ days: activityHistoryDays + 1 }), body: '- [ ] ignored' },
    ])
    const service = await app.container.make(StatsService)

    const page = await service.taskChecks(user, null)

    assert.isAbove(maxTaskChecksPerPage, 3)
    assert.deepEqual(
      page.checks.map((check) => check.id),
      [checked!.id]
    )
    assert.isFalse(page.has_more)
  })
})
