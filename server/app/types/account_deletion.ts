/** Sign-in of an account waiting for its purge, kept in the session until « Cancel deletion ». */
export interface PendingRestore {
  userId: string
  /** Unix time, in seconds, at which the credentials were accepted. */
  startedAt: number
}

/** What a run of the account purge did. */
export interface PurgeOutcome {
  /** Accounts erased with all their data. */
  purged: number
  /** Accounts left for the next run after an error (logged). */
  failed: number
}
