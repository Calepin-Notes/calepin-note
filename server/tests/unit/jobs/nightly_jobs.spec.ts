import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import PurgeSyncMutations from '#jobs/purge_sync_mutations'
import PurgeAgentActivity from '#jobs/purge_agent_activity'
import PurgeDeletedAccounts from '#jobs/purge_deleted_accounts'
import PurgeUnusedAttachments from '#jobs/purge_unused_attachments'
import PurgeExcessRevisions from '#jobs/purge_excess_revisions'
import ReconcileSubscriptions from '#jobs/reconcile_subscriptions'
import SubscriptionService from '#billing/subscription_service'
import AttachmentPurgeService from '#services/attachment_purge_service'
import NoteRevisionPurgeService from '#services/note_revision_purge_service'
import SyncMutationService from '#services/sync_mutation_service'
import AgentActivityService from '#services/agent_activity_service'
import AccountDeletionService from '#services/account_deletion_service'
import BackupService from '#services/backup_service'
import BackupDatabase from '#jobs/backup_database'
import { nightlyJobOptions } from '#helpers/nightly_jobs'
import { runJob } from '#tests/utils/jobs'

/** A stand-in of a purge service that records the windows it was given. */
function purgeRecorder(deleted = 0) {
  const windows: number[] = []
  return {
    windows,
    service: {
      purgeOlderThan: async (days: number) => {
        windows.push(days)
        return deleted
      },
    },
  }
}

test.group('PurgeSyncMutations job', (group) => {
  group.each.teardown(() => app.container.restore(SyncMutationService))

  test('purges the stored results older than its window', async ({ assert }) => {
    const recorder = purgeRecorder(3)
    app.container.swap(
      SyncMutationService,
      () => recorder.service as unknown as SyncMutationService
    )

    await runJob(PurgeSyncMutations, { days: 30 })

    assert.deepEqual(recorder.windows, [30])
  })

  test('refuses a window under one day and purges nothing', async ({ assert }) => {
    const recorder = purgeRecorder()
    app.container.swap(
      SyncMutationService,
      () => recorder.service as unknown as SyncMutationService
    )

    await assert.rejects(() => runJob(PurgeSyncMutations, { days: 0 }), /whole number of days/)
    assert.deepEqual(recorder.windows, [])
  })
})

test.group('PurgeAgentActivity job', (group) => {
  group.each.teardown(() => app.container.restore(AgentActivityService))

  test('purges the activity older than its window', async ({ assert }) => {
    const recorder = purgeRecorder(2)
    app.container.swap(
      AgentActivityService,
      () => recorder.service as unknown as AgentActivityService
    )

    await runJob(PurgeAgentActivity, { days: 30 })

    assert.deepEqual(recorder.windows, [30])
  })

  test('refuses a window that is not a whole number of days', async ({ assert }) => {
    const recorder = purgeRecorder()
    app.container.swap(
      AgentActivityService,
      () => recorder.service as unknown as AgentActivityService
    )

    await assert.rejects(() => runJob(PurgeAgentActivity, { days: 1.5 }), /whole number of days/)
    assert.deepEqual(recorder.windows, [])
  })
})

test.group('PurgeDeletedAccounts job', (group) => {
  group.each.teardown(() => app.container.restore(AccountDeletionService))

  test('purges the overdue accounts', async ({ assert }) => {
    let runs = 0
    app.container.swap(
      AccountDeletionService,
      () =>
        ({
          purgeDue: async () => {
            runs++
            return { purged: 2, failed: 0 }
          },
        }) as unknown as AccountDeletionService
    )

    await runJob(PurgeDeletedAccounts, {})

    assert.equal(runs, 1)
  })

  test('fails when an account could not be purged, so the run is recorded', async ({ assert }) => {
    app.container.swap(
      AccountDeletionService,
      () =>
        ({
          purgeDue: async () => ({ purged: 1, failed: 1 }),
        }) as unknown as AccountDeletionService
    )

    await assert.rejects(() => runJob(PurgeDeletedAccounts, {}), /1 failed and will be tried again/)
  })
})

test.group('PurgeUnusedAttachments job', (group) => {
  group.each.teardown(() => app.container.restore(AttachmentPurgeService))

  function swapPurge(failed: number) {
    const windows: number[] = []
    app.container.swap(
      AttachmentPurgeService,
      () =>
        ({
          purgeUnused: async (days: number) => {
            windows.push(days)
            return { deleted: 1, files: 1, failed }
          },
        }) as unknown as AttachmentPurgeService
    )
    return windows
  }

  test('purges with its window', async ({ assert }) => {
    const windows = swapPurge(0)

    await runJob(PurgeUnusedAttachments, { days: 30 })

    assert.deepEqual(windows, [30])
  })

  test('refuses a window under one day and purges nothing', async ({ assert }) => {
    const windows = swapPurge(0)

    await assert.rejects(() => runJob(PurgeUnusedAttachments, { days: 0 }), /whole number of days/)
    assert.deepEqual(windows, [])
  })

  test('fails when an account could not be purged, so the run is recorded', async ({ assert }) => {
    swapPurge(1)

    await assert.rejects(() => runJob(PurgeUnusedAttachments, { days: 30 }), /1 account/)
  })
})

test.group('PurgeExcessRevisions job', (group) => {
  group.each.teardown(() => app.container.restore(NoteRevisionPurgeService))

  function swapPurge(failed: number) {
    const runs: number[] = []
    app.container.swap(
      NoteRevisionPurgeService,
      () =>
        ({
          purgeExcess: async () => {
            runs.push(1)
            return { deleted: 4, failed }
          },
        }) as unknown as NoteRevisionPurgeService
    )
    return runs
  }

  test('trims the histories', async ({ assert }) => {
    const runs = swapPurge(0)

    await runJob(PurgeExcessRevisions, {})

    assert.lengthOf(runs, 1)
  })

  test('fails when an account could not be trimmed, so the run is recorded', async ({ assert }) => {
    swapPurge(1)

    await assert.rejects(() => runJob(PurgeExcessRevisions, {}), /1 account/)
  })
})

test.group('ReconcileSubscriptions job', (group) => {
  group.each.teardown(() => app.container.restore(SubscriptionService))

  function swapCheck(failed: number) {
    const runs: number[] = []
    app.container.swap(
      SubscriptionService,
      () =>
        ({
          reconcile: async () => {
            runs.push(1)
            return { checked: 3, failed }
          },
        }) as unknown as SubscriptionService
    )
    return runs
  }

  test('checks the subscriptions, and may run an hour', async ({ assert }) => {
    const runs = swapCheck(0)

    await runJob(ReconcileSubscriptions, {})

    assert.lengthOf(runs, 1)
    assert.deepEqual(ReconcileSubscriptions.options, { ...nightlyJobOptions, timeout: '1h' })
  })

  test('fails when an account could not be checked, so the run is recorded', async ({ assert }) => {
    swapCheck(1)

    await assert.rejects(() => runJob(ReconcileSubscriptions, {}), /1 account/)
  })
})

test.group('nightly job options', () => {
  test('never retry and keep failed runs 30 days', ({ assert }) => {
    assert.deepEqual(nightlyJobOptions, { maxRetries: 0, removeOnFail: { age: '30d' } })
    assert.strictEqual(PurgeSyncMutations.options, nightlyJobOptions)
    assert.strictEqual(PurgeAgentActivity.options, nightlyJobOptions)
    assert.strictEqual(PurgeDeletedAccounts.options, nightlyJobOptions)
    assert.strictEqual(PurgeUnusedAttachments.options, nightlyJobOptions)
    assert.strictEqual(PurgeExcessRevisions.options, nightlyJobOptions)
  })
})

test.group('BackupDatabase job', (group) => {
  group.each.teardown(() => app.container.restore(BackupService))

  test('backs up, rotates, then copies off-site', async ({ assert }) => {
    const steps: string[] = []
    app.container.swap(
      BackupService,
      () =>
        ({
          create: async () => {
            steps.push('create')
            return '2026-12-18T013000Z'
          },
          rotate: async () => {
            steps.push('rotate')
            return { kept: ['2026-12-18T013000Z'], removed: ['2026-12-01T013000Z'] }
          },
          offsite: async () => {
            steps.push('offsite')
            return { copied: ['2026-12-18T013000Z'], removed: [], failed: [] }
          },
        }) as unknown as BackupService
    )

    await runJob(BackupDatabase, {})

    assert.deepEqual(steps, ['create', 'rotate', 'offsite'])
  })

  test('fails without rotating when the backup cannot be written', async ({ assert }) => {
    let rotated = false
    app.container.swap(
      BackupService,
      () =>
        ({
          create: async () => {
            throw new Error('disk full')
          },
          rotate: async () => {
            rotated = true
            return { kept: [], removed: [] }
          },
        }) as unknown as BackupService
    )

    await assert.rejects(() => runJob(BackupDatabase, {}), /disk full/)
    assert.isFalse(rotated)
  })

  test('may run an hour, and is never retried', ({ assert }) => {
    assert.deepEqual(BackupDatabase.options, { ...nightlyJobOptions, timeout: '1h' })
  })
})
