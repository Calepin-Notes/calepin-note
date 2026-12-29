/**
 * Errors of the backups (`BackupService`), raised to the operator through
 * the `backup:*` commands and the nightly job, never to an HTTP client.
 */

/** No backup of that name, locally (or on the off-site remote). */
export class BackupNotFoundError extends Error {
  constructor(readonly backup: string) {
    super(`No backup named ${backup}`)
  }
}

/**
 * A tool the backups run (`pg_dump`, `pg_restore`, `tar`, `rclone`) failed.
 * The message carries its error output, never the database password (it
 * goes to the tool through its environment only).
 */
export class BackupCommandError extends Error {
  constructor(
    readonly tool: string,
    readonly output: string
  ) {
    super(`${tool} failed: ${output.trim().slice(-2000)}`)
  }
}

/** The off-site copy was asked for while `BACKUP_RCLONE_REMOTE` is not set. */
export class BackupRemoteMissingError extends Error {
  constructor() {
    super('Set BACKUP_RCLONE_REMOTE to use the off-site copy')
  }
}

/**
 * The attachments root of a restore is the filesystem root, or the app's own
 * directory, the backup directory or one of their ancestors (an empty or
 * wrong `ATTACHMENTS_DIR`): emptying it would erase the app or the backups,
 * so the restore stops before anything.
 */
export class BackupUnsafeRootError extends Error {
  constructor(readonly root: string) {
    super(`Refusing to restore attachments into ${root}: check ATTACHMENTS_DIR and BACKUP_DIR`)
  }
}

/**
 * `BACKUP_DIR` is `ATTACHMENTS_DIR` or lies under it: each backup would archive
 * the earlier ones and the archive being written, and a restore refuses that
 * layout. The backup stops before writing anything (issue #430).
 */
export class BackupInsideAttachmentsError extends Error {
  constructor(
    readonly directory: string,
    readonly attachmentsRoot: string
  ) {
    super(
      `Refusing to back up: BACKUP_DIR (${directory}) is inside ATTACHMENTS_DIR (${attachmentsRoot}). Move BACKUP_DIR out of it.`
    )
  }
}
