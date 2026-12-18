import { test } from '@japa/runner'
import app from '@adonisjs/core/services/app'
import PurgeSyncMutations from '#jobs/purge_sync_mutations'
import PurgeAgentActivity from '#jobs/purge_agent_activity'
import PurgeDeletedAccounts from '#jobs/purge_deleted_accounts'
import SyncMutationService from '#services/sync_mutation_service'
import AgentActivityService from '#services/agent_activity_service'
import AccountDeletionService from '#services/account_deletion_service'
import { purgeJobOptions } from '#helpers/purge_jobs'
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

test.group('purge job options', () => {
  test('never retry and keep failed runs 30 days', ({ assert }) => {
    assert.deepEqual(purgeJobOptions, { maxRetries: 0, removeOnFail: { age: '30d' } })
    assert.strictEqual(PurgeSyncMutations.options, purgeJobOptions)
    assert.strictEqual(PurgeAgentActivity.options, purgeJobOptions)
    assert.strictEqual(PurgeDeletedAccounts.options, purgeJobOptions)
  })
})
