import { test } from '@japa/runner'
import {
  backupDate,
  backupName,
  backupsToKeep,
  backupsToRemove,
  isBackupLeftover,
  latestOfEachDay,
  sortedBackups,
} from '#helpers/backup_retention'

/** Names of backups taken at 02:30 UTC on each day from `first`, for `days` days. */
function nightly(first: string, days: number): string[] {
  const start = Date.parse(`${first}T02:30:00Z`)
  return Array.from({ length: days }, (_, day) => backupName(new Date(start + day * 86_400_000)))
}

test.group('backup names', () => {
  test('are the UTC time of the backup, safe as a directory name', ({ assert }) => {
    const name = backupName(new Date('2026-12-18T02:30:05.123Z'))

    assert.equal(name, '2026-12-18T023005Z')
    assert.equal(backupDate(name)?.toISOString(), '2026-12-18T02:30:05.000Z')
  })

  test('anything else is not a backup', ({ assert }) => {
    for (const name of ['.2026-12-18T023005Z.tmp', '2026-13-01T000000Z', 'notes', '2026-12-18']) {
      assert.isNull(backupDate(name), name)
    }
  })

  test('sort most recent first, other names left out', ({ assert }) => {
    const sorted = sortedBackups(['2026-12-01T023000Z', 'lost+found', '2026-12-03T023000Z'])

    assert.deepEqual(sorted, ['2026-12-03T023000Z', '2026-12-01T023000Z'])
  })

  test('the hidden directory of an interrupted run is a leftover', ({ assert }) => {
    assert.isTrue(isBackupLeftover('.2026-12-18T023005Z.tmp'))
    assert.isTrue(isBackupLeftover('.restore-2026-12-18T023005Z.tmp'))
    assert.isFalse(isBackupLeftover('2026-12-18T023005Z'))
    assert.isFalse(isBackupLeftover('.hidden'))
  })

  test('the latest backup of each day, most recent first', ({ assert }) => {
    const names = ['2026-12-01T023000Z', '2026-12-02T150000Z', '2026-12-02T023000Z', 'notes']

    assert.deepEqual(latestOfEachDay(names), ['2026-12-02T150000Z', '2026-12-01T023000Z'])
  })
})

test.group('backup retention', () => {
  test('keeps every backup while there are 7 or fewer', ({ assert }) => {
    const names = nightly('2026-12-01', 5)

    assert.sameMembers(backupsToKeep(names), names)
    assert.deepEqual(backupsToRemove(names), [])
  })

  test('keeps the 7 most recent and the latest of the 4 most recent Sundays', ({ assert }) => {
    // 2026-11-01 is a Sunday; 60 nightly backups up to 2026-12-30.
    const names = nightly('2026-11-01', 60)

    const kept = backupsToKeep(names)

    assert.deepEqual(kept, [
      '2026-12-30T023000Z',
      '2026-12-29T023000Z',
      '2026-12-28T023000Z',
      '2026-12-27T023000Z',
      '2026-12-26T023000Z',
      '2026-12-25T023000Z',
      '2026-12-24T023000Z',
      '2026-12-20T023000Z',
      '2026-12-13T023000Z',
      '2026-12-06T023000Z',
    ])
    assert.lengthOf(backupsToRemove(names), 50)
  })

  test('manual backups never push the nightly ones of earlier days out', ({ assert }) => {
    const manual = ['2026-12-09T100000Z', '2026-12-09T120000Z', '2026-12-09T140000Z']
    const names = [...nightly('2026-12-01', 9), ...manual]

    const kept = backupsToKeep(names)

    // 7 days, 2026-12-03 to 2026-12-09 (latest of that day only), and Sunday 2026-12-06.
    assert.deepEqual(kept, [
      '2026-12-09T140000Z',
      '2026-12-08T023000Z',
      '2026-12-07T023000Z',
      '2026-12-06T023000Z',
      '2026-12-05T023000Z',
      '2026-12-04T023000Z',
      '2026-12-03T023000Z',
    ])
  })

  test('keeps only the latest backup of a Sunday', ({ assert }) => {
    const sunday = ['2026-12-06T023000Z', '2026-12-06T180000Z']
    const names = [...sunday, ...nightly('2026-12-07', 7)]

    const removed = backupsToRemove(names)

    assert.deepEqual(removed, ['2026-12-06T023000Z'])
  })

  test('never removes a name that is not a backup', ({ assert }) => {
    const names = [...nightly('2026-11-01', 30), 'lost+found', '.2026-12-01T023000Z.tmp']

    const removed = backupsToRemove(names)

    assert.notInclude(removed, 'lost+found')
    assert.notInclude(removed, '.2026-12-01T023000Z.tmp')
  })
})
