import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import { activityHistoryDays } from '@calepin/shared'
import {
  clockMargin,
  revisionTaskChecks,
  taskChecksLowerBound,
  taskChecksPage,
} from '#helpers/task_checks'
import type { ScannedRevision } from '#types/stats'

const now = DateTime.fromISO('2026-06-15T12:00:00.000Z', { zone: 'utc' })
const floor = now.minus({ days: activityHistoryDays })

function scanned(id: string, at: DateTime, checked = 1): ScannedRevision {
  return {
    id,
    createdAt: at,
    body: '- [x] done\n'.repeat(checked),
    previousBody: '- [ ] done\n'.repeat(checked),
  }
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

  test('keeps a since up to now, the cursor of a revision just written', ({ assert }) => {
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

test.group('helpers / task_checks / revision count', () => {
  test('counts the tasks checked since the previous revision', ({ assert }) => {
    const revision = {
      ...scanned('a', now),
      body: '- [x] one\n- [x] two\n- [ ] three',
      previousBody: '- [x] one\n- [ ] two\n- [ ] three',
    }

    assert.equal(revisionTaskChecks(revision), 1)
  })

  test('counts nothing without a previous revision', ({ assert }) => {
    assert.equal(revisionTaskChecks({ ...scanned('a', now), previousBody: null }), 0)
  })

  test('counts nothing when the body was not read', ({ assert }) => {
    assert.equal(revisionTaskChecks({ ...scanned('a', now), body: null }), 0)
  })

  test('counts every checked task against an empty previous body', ({ assert }) => {
    assert.equal(revisionTaskChecks({ ...scanned('a', now, 2), previousBody: '' }), 2)
  })
})

test.group('helpers / task_checks / page', () => {
  test('lists the revisions that checked tasks, in the order read', ({ assert }) => {
    const first = now.minus({ hours: 2 })
    const last = now.minus({ hours: 1 })
    const rows = [
      scanned('a', first, 2),
      { ...scanned('b', first), body: null },
      scanned('c', last),
    ]

    const page = taskChecksPage(rows, { lowerBound: floor, pageSize: 10 })

    assert.deepEqual(page, {
      checks: [
        { id: 'a', at: first.toISO()!, count: 2 },
        { id: 'c', at: last.toISO()!, count: 1 },
      ],
      next_since: last.minus(clockMargin).toISO()!,
      has_more: false,
    })
  })

  test('answers the lower bound as cursor when nothing was read', ({ assert }) => {
    const page = taskChecksPage([], { lowerBound: floor, pageSize: 10 })

    assert.deepEqual(page, { checks: [], next_since: floor.toISO()!, has_more: false })
  })

  test('sets the cursor from the last revision even when it checked nothing', ({ assert }) => {
    const last = now.minus({ hours: 1 })
    const rows = [scanned('a', now.minus({ hours: 2 })), { ...scanned('b', last), body: null }]

    const page = taskChecksPage(rows, { lowerBound: floor, pageSize: 10 })

    assert.equal(page.next_since, last.minus(clockMargin).toISO()!)
    assert.lengthOf(page.checks, 1)
  })

  test('cuts at the page size, the cursor exactly on the last revision', ({ assert }) => {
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

    const page = taskChecksPage([scanned('a', at)], { lowerBound: floor, pageSize: 10 })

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
