import { test } from '@japa/runner'
import { readdir, readFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import { QueueManager } from '@adonisjs/queue'
import type { ScheduleData } from '@adonisjs/queue/types'
import { agentActivityRetentionDays } from '@calepin/shared'
import { unusedAttachmentRetentionDays } from '#constants/attachments'
import { syncMutationRetentionDays } from '#constants/sync'

/** The job that does the work of each purge command, run by the scheduler. */
const jobOfPurgeCommand: Record<string, string> = {
  'sync:purge-mutations': 'PurgeSyncMutations',
  'agents:purge-activity': 'PurgeAgentActivity',
  'accounts:purge-deleted': 'PurgeDeletedAccounts',
  'attachments:purge-unused': 'PurgeUnusedAttachments',
  'revisions:purge-excess': 'PurgeExcessRevisions',
}

/** Names of the Ace commands of the app that purge data (`*:purge-*`). */
async function purgeCommandNames(): Promise<string[]> {
  const directory = app.makePath('commands')
  const entries = await readdir(directory)
  const files = entries.filter((file) => file.endsWith('.ts'))
  const names = await Promise.all(
    files.map(async (file) => {
      const source = await readFile(`${directory}/${file}`, 'utf8')
      return source.match(/static commandName = '([^']+)'/)?.[1]
    })
  )
  return names.filter((name): name is string => name?.includes(':purge-') ?? false)
}

test.group('Scheduler (start/scheduler.ts)', (group) => {
  let schedules: ScheduleData[] = []

  group.setup(async () => {
    const fake = QueueManager.fake()
    await import('#start/scheduler')
    schedules = await fake.listSchedules()
    return () => QueueManager.restore()
  })

  test('schedules the backup then the subscription check and the five purges every night, Paris time', ({
    assert,
  }) => {
    const timing = schedules.map(({ id, name, cronExpression, timezone, status }) => ({
      id,
      name,
      cronExpression,
      timezone,
      status,
    }))

    assert.sameDeepMembers(timing, [
      {
        id: 'backup',
        name: 'BackupDatabase',
        cronExpression: '30 2 * * *',
        timezone: 'Europe/Paris',
        status: 'active',
      },
      {
        id: 'reconcile-subscriptions',
        name: 'ReconcileSubscriptions',
        cronExpression: '0 3 * * *',
        timezone: 'Europe/Paris',
        status: 'active',
      },
      {
        id: 'purge-sync-mutations',
        name: 'PurgeSyncMutations',
        cronExpression: '15 3 * * *',
        timezone: 'Europe/Paris',
        status: 'active',
      },
      {
        id: 'purge-agent-activity',
        name: 'PurgeAgentActivity',
        cronExpression: '30 3 * * *',
        timezone: 'Europe/Paris',
        status: 'active',
      },
      {
        id: 'purge-deleted-accounts',
        name: 'PurgeDeletedAccounts',
        cronExpression: '45 3 * * *',
        timezone: 'Europe/Paris',
        status: 'active',
      },
      {
        id: 'purge-unused-attachments',
        name: 'PurgeUnusedAttachments',
        cronExpression: '0 4 * * *',
        timezone: 'Europe/Paris',
        status: 'active',
      },
      {
        id: 'purge-excess-revisions',
        name: 'PurgeExcessRevisions',
        cronExpression: '15 4 * * *',
        timezone: 'Europe/Paris',
        status: 'active',
      },
    ])
  })

  test('gives the retention windows of the app as payloads', ({ assert }) => {
    const payloadOf = (id: string) => schedules.find((schedule) => schedule.id === id)?.payload

    assert.deepEqual(payloadOf('purge-sync-mutations'), { days: syncMutationRetentionDays })
    assert.deepEqual(payloadOf('purge-agent-activity'), { days: agentActivityRetentionDays })
    assert.deepEqual(payloadOf('purge-deleted-accounts'), {})
    assert.deepEqual(payloadOf('purge-unused-attachments'), { days: unusedAttachmentRetentionDays })
    assert.deepEqual(payloadOf('purge-excess-revisions'), {})
    assert.deepEqual(payloadOf('backup'), {})
    assert.deepEqual(payloadOf('reconcile-subscriptions'), {})
  })

  test('runs every purge command of the app as a scheduled job', async ({ assert }) => {
    const commands = await purgeCommandNames()

    assert.sameMembers(commands, Object.keys(jobOfPurgeCommand))
    assert.includeMembers(
      schedules.map((schedule) => schedule.name),
      Object.values(jobOfPurgeCommand)
    )
  })
})
