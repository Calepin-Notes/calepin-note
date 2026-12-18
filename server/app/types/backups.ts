/** Types of the backups (`BackupService`, `backup:*` commands, nightly job). */

/** What a local rotation kept and removed, most recent first. */
export interface RotationOutcome {
  kept: string[]
  removed: string[]
}

/** What an off-site run did. */
export interface OffsiteOutcome {
  /** Local backups copied (or already there: rclone skips identical files). */
  copied: string[]
  /** Off-site backups beyond the retention, removed there. */
  removed: string[]
  /** Local backups whose copy failed: tried again on the next run. */
  failed: string[]
}

/** Names an action succeeded on, and those it failed on with the error. */
export interface InTurnOutcome {
  done: string[]
  failed: { name: string; error: unknown }[]
}
