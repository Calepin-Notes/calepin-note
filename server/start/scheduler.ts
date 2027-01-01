/*
|--------------------------------------------------------------------------
| Scheduler
|--------------------------------------------------------------------------
|
| Daily maintenance jobs (SPEC §11.16, issues #219 and #220), run by the worker
| (`node ace queue:work`). Loaded by the HTTP server only (adonisrc.ts):
| each boot defines the schedules again without resetting them, and a run
| missed while the stack was down happens once when the worker starts.
|
*/
import { agentActivityRetentionDays } from '@calepin/shared'
import BackupDatabase from '#jobs/backup_database'
import PurgeAgentActivity from '#jobs/purge_agent_activity'
import PurgeDeletedAccounts from '#jobs/purge_deleted_accounts'
import PurgeExcessRevisions from '#jobs/purge_excess_revisions'
import PurgeSyncMutations from '#jobs/purge_sync_mutations'
import PurgeUnusedAttachments from '#jobs/purge_unused_attachments'
import ReconcileSubscriptions from '#jobs/reconcile_subscriptions'
import { unusedAttachmentRetentionDays } from '#constants/attachments'
import { syncMutationRetentionDays } from '#constants/sync'

/** Night hours of the operator's users, staggered so the purges never overlap. */
export const scheduleTimezone = 'Europe/Paris'

// Backup first, before the purges erase anything.
await BackupDatabase.schedule({}).id('backup').cron('30 2 * * *').timezone(scheduleTimezone)

await PurgeSyncMutations.schedule({ days: syncMutationRetentionDays })
  .id('purge-sync-mutations')
  .cron('15 3 * * *')
  .timezone(scheduleTimezone)

await PurgeAgentActivity.schedule({ days: agentActivityRetentionDays })
  .id('purge-agent-activity')
  .cron('30 3 * * *')
  .timezone(scheduleTimezone)

// The grace period of deleted accounts lives in the service (`accountDeletionGraceDays`).
await PurgeDeletedAccounts.schedule({})
  .id('purge-deleted-accounts')
  .cron('45 3 * * *')
  .timezone(scheduleTimezone)

await PurgeUnusedAttachments.schedule({ days: unusedAttachmentRetentionDays })
  .id('purge-unused-attachments')
  .cron('0 4 * * *')
  .timezone(scheduleTimezone)

// The 30 days left to an account back on the free plan live in `PlanService`.
await PurgeExcessRevisions.schedule({})
  .id('purge-excess-revisions')
  .cron('15 4 * * *')
  .timezone(scheduleTimezone)

// Before the purge of deleted accounts: their renewals are stopped by then.
await ReconcileSubscriptions.schedule({})
  .id('reconcile-subscriptions')
  .cron('0 3 * * *')
  .timezone(scheduleTimezone)
