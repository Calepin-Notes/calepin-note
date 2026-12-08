/**
 * Idempotence window of pushes: stored results (`sync_mutations`) older
 * than this are purged by `node ace sync:purge-mutations`.
 */
export const syncMutationRetentionDays = 30
