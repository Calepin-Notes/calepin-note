import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { activityHistoryDays, maxLoggedTaskChecks } from '@calepin/shared'
import {
  clockMargin,
  datedTaskChecks,
  parseLoggedTaskChecks,
  taskChecksLowerBound,
  taskChecksPage,
} from '#helpers/task_checks'
import type { ScannedTaskCheck } from '#types/stats'

const now = DateTime.fromISO('2026-06-15T12:00:00.000Z', { zone: 'utc' })
const floor = now.minus({ days: activityHistoryDays })

const checkedAt = now.minus({ days: 3 })

function scanned(id: string, createdAt: DateTime, count = 1): ScannedTaskCheck {
  return { id, noteId: `note-${id}`, checkedAt, createdAt, count }
}

test.group('helpers / task_checks / lower bound', () => {
  test('starts at the history floor without a since', ({ assert }) => {
    assert.equal(taskChecksLowerBound(null, now).toMillis(), floor.toMillis())
  })

  test('raises a since older than the history floor', ({ assert }) => {
    const since = floor.minus({ days: 30 })

    assert.equal(taskChecksLowerBound(since, now).toMillis(), floor.toMillis())
  })

  test('keeps a since inside the history window', ({ assert }) => {
    const since = now.minus({ days: 3 })

    assert.equal(taskChecksLowerBound(since, now).toMillis(), since.toMillis())
  })

  test('keeps a since up to now, the cursor of an entry just written', ({ assert }) => {
    const since = now.minus({ milliseconds: 1 })

    assert.equal(taskChecksLowerBound(since, now).toMillis(), since.toMillis())
    assert.equal(taskChecksLowerBound(now, now).toMillis(), now.toMillis())
  })

  test('brings a future since back to a margin before now', ({ assert }) => {
    const expected = now.minus(clockMargin).toMillis()

    assert.equal(taskChecksLowerBound(now.plus({ milliseconds: 1 }), now).toMillis(), expected)
    assert.equal(taskChecksLowerBound(now.plus({ days: 1 }), now).toMillis(), expected)
  })
})

test.group('helpers / task_checks / log of a device', () => {
  test('reads a well-formed log, without anything else its entries hold', ({ assert }) => {
    const at = '2026-06-10T08:00:00.000Z'

    assert.deepEqual(parseLoggedTaskChecks([{ at, count: 2, text: 'private' }]), [{ at, count: 2 }])
    assert.deepEqual(parseLoggedTaskChecks([]), [])
  })

  test('ignores a malformed log: {$self}')
    .with([
      undefined,
      null,
      'text',
      {},
      [null],
      [{ at: 'yesterday', count: 1 }],
      [{ at: 1_750_000_000_000, count: 1 }],
      [{ at: '2026-06-10T08:00:00.000Z' }],
      [{ at: '2026-06-10T08:00:00.000Z', count: 0 }],
      [{ at: '2026-06-10T08:00:00.000Z', count: 1.5 }],
      [{ at: '2026-06-10T08:00:00.000Z', count: 10_001 }],
      [{ at: '2026-06-10T08:00:00.000Z', count: 1 }, { count: 1 }],
    ] as unknown[])
    .run(({ assert }, value) => {
      assert.isUndefined(parseLoggedTaskChecks(value))
    })

  test('ignores a log longer than the protocol allows', ({ assert }) => {
    const entry = { at: '2026-06-10T08:00:00.000Z', count: 1 }

    assert.isUndefined(parseLoggedTaskChecks(Array(maxLoggedTaskChecks + 1).fill(entry)))
    assert.lengthOf(parseLoggedTaskChecks(Array(maxLoggedTaskChecks).fill(entry))!, 1000)
  })
})

test.group('helpers / task_checks / dates', () => {
  const [before, after] = ['- [ ] one\n- [ ] two', '- [x] one\n- [x] two']
  const datesOf = (at: DateTime) =>
    datedTaskChecks({ logged: [{ at: at.toISO()!, count: 1 }], before, after }, now).map((check) =>
      check.checkedAt.toMillis()
    )

  test('keeps the dates and the counts of the device', ({ assert }) => {
    const [monday, tuesday] = [now.minus({ days: 4 }), now.minus({ days: 3 })]
    const logged = [
      { at: monday.toISO()!, count: 1 },
      { at: tuesday.toISO()!, count: 3 },
    ]

    const checks = datedTaskChecks({ logged, before, after }, now)

    assert.deepEqual(
      checks.map((check) => [check.checkedAt.toMillis(), check.count]),
      [
        [monday.toMillis(), 1],
        [tuesday.toMillis(), 3],
      ]
    )
  })

  test('replaces a date in the future or before the history window by now', ({ assert }) => {
    assert.deepEqual(datesOf(now.plus({ milliseconds: 1 })), [now.toMillis()])
    assert.deepEqual(datesOf(floor.minus({ milliseconds: 1 })), [now.toMillis()])
    assert.deepEqual(datesOf(now), [now.toMillis()])
    assert.deepEqual(datesOf(floor), [floor.toMillis()])
  })

  test('believes a device that says nothing was checked', ({ assert }) => {
    assert.deepEqual(datedTaskChecks({ logged: [], before, after }, now), [])
  })

  test('compares the bodies without a log, the tasks dated now', ({ assert }) => {
    const checks = datedTaskChecks({ logged: undefined, before, after }, now)

    assert.deepEqual(checks, [{ checkedAt: now, count: 2 }])
    assert.deepEqual(datedTaskChecks({ logged: undefined, before, after: before }, now), [])
  })

  test('counts nothing for a new note without a log', ({ assert }) => {
    assert.deepEqual(datedTaskChecks({ logged: undefined, before: null, after }, now), [])
  })
})

test.group('helpers / task_checks / page', () => {
  test('lists the entries in the order read, at the date of the device', ({ assert }) => {
    const last = now.minus({ hours: 1 })
    const rows = [scanned('a', now.minus({ hours: 2 }), 2), scanned('b', last)]

    const page = taskChecksPage(rows, { lowerBound: floor, pageSize: 10 })

    assert.deepEqual(page, {
      checks: [
        { id: 'a', note_id: 'note-a', at: checkedAt.toISO()!, count: 2 },
        { id: 'b', note_id: 'note-b', at: checkedAt.toISO()!, count: 1 },
      ],
      next_since: last.minus(clockMargin).toISO()!,
      has_more: false,
    })
  })

  test('answers the lower bound as cursor when nothing was read', ({ assert }) => {
    const page = taskChecksPage([], { lowerBound: floor, pageSize: 10 })

    assert.deepEqual(page, { checks: [], next_since: floor.toISO()!, has_more: false })
  })

  test('cuts at the page size, the cursor exactly on the last entry', ({ assert }) => {
    const second = now.minus({ hours: 2 })
    const rows = [
      scanned('a', now.minus({ hours: 3 })),
      scanned('b', second),
      scanned('c', now.minus({ hours: 1 })),
    ]

    const page = taskChecksPage(rows, { lowerBound: floor, pageSize: 2 })

    assert.deepEqual(
      page.checks.map((check) => check.id),
      ['a', 'b']
    )
    assert.equal(page.next_since, second.toISO()!)
    assert.isTrue(page.has_more)
  })

  test('writes dates in UTC with milliseconds', ({ assert }) => {
    const at = DateTime.fromISO('2026-06-01T10:00:00.250+02:00', { setZone: true })

    const page = taskChecksPage([{ ...scanned('a', at), checkedAt: at }], {
      lowerBound: floor,
      pageSize: 10,
    })

    assert.equal(page.checks[0]?.at, '2026-06-01T08:00:00.250Z')
    assert.equal(page.next_since, '2026-06-01T07:55:00.250Z')
  })

  test('steps past an instant that fills a whole page, so the cursor advances', ({ assert }) => {
    const at = now.minus({ hours: 1 })
    const rows = [scanned('a', at), scanned('b', at), scanned('c', at)]

    const page = taskChecksPage(rows, { lowerBound: floor, pageSize: 2 })

    assert.equal(page.next_since, at.plus({ milliseconds: 1 }).toISO()!)
    assert.isTrue(page.has_more)
  })

  test('brings the cursor back by the margin after a full last page', ({ assert }) => {
    const at = now.minus({ hours: 1 })

    const page = taskChecksPage([scanned('a', at), scanned('b', at)], {
      lowerBound: floor,
      pageSize: 2,
    })

    assert.equal(page.next_since, at.minus(clockMargin).toISO()!)
    assert.isFalse(page.has_more)
  })
})
