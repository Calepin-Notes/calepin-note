import { execFile, spawn } from 'node:child_process'
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { isAbsolute, join, relative } from 'node:path'
import { promisify } from 'node:util'
import { inject } from '@adonisjs/core'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import env from '#start/env'
import AttachmentStorage from '#services/attachment_storage'
import {
  backupName,
  backupsToRemove,
  isBackupLeftover,
  sortedBackups,
} from '#helpers/backup_retention'
import type { InTurnOutcome, OffsiteOutcome, RotationOutcome } from '#types/backups'
import {
  BackupCommandError,
  BackupInsideAttachmentsError,
  BackupNotFoundError,
  BackupRemoteMissingError,
  BackupUnsafeRootError,
} from '#exceptions/backup_errors'
import { isUnsafeRestoreRoot, isWithin, resolveRealPath } from '#helpers/restore_root'

const run = promisify(execFile)

/** File of the database in a backup (`pg_dump` custom format). */
export const databaseFile = 'database.dump'

/** File of the attachment files in a backup (gzipped tar). */
export const attachmentsFile = 'attachments.tar.gz'

/**
 * Attachment files written while the database was being dumped (gzipped
 * tar), only when there were some: see `BackupService.create`.
 */
export const lateAttachmentsFile = 'attachments-late.tar.gz'

/**
 * Tables whose rows a backup leaves out: the queue's pending jobs and
 * schedules. Restored, they would replay the nightly runs "missed" since
 * the backup (purges included) as soon as the worker starts; left empty,
 * the app defines the schedules again at boot, next run in the future.
 */
export const tablesWithoutData = ['queue_jobs', 'queue_schedules']

/**
 * Margin before the attachment archive starts within which a file counts as
 * late: a file written just before (temporary name) can be renamed into
 * place after `tar` walked its directory.
 */
const lateFileMarginMs = 60_000

/** `remote:path/name`, or `remote:name` for the root of a remote (`offsite:`). */
export function remotePath(remote: string, name: string): string {
  return remote.endsWith(':') ? `${remote}${name}` : `${remote}/${name}`
}

/** The PostgreSQL client tools, the only ones given the database password. */
const postgresTools = new Set(['pg_dump', 'pg_restore', 'psql'])

/**
 * Backups of the database and the attachment files (SPEC §11.16, issue
 * #220): one directory per run under `BACKUP_DIR`, rotated, and copied to an
 * off-site rclone remote when `BACKUP_RCLONE_REMOTE` is set. Runs the
 * PostgreSQL client tools, `tar` and `rclone` as programs, never through a
 * shell; the database password reaches the PostgreSQL tools through their
 * environment only.
 */
@inject()
export default class BackupService {
  constructor(private readonly attachments: AttachmentStorage) {}

  /** Read on every call so that tests can point it to a temporary directory. */
  get directory(): string {
    // An empty value means unset too: never the server directory itself.
    const dir = env.get('BACKUP_DIR') || 'storage/backups'
    return isAbsolute(dir) ? dir : app.makePath(dir)
  }

  /** The off-site rclone destination (`remote:path`), if configured. */
  get remote(): string | null {
    const remote = env.get('BACKUP_RCLONE_REMOTE')?.trim()
    return remote ? remote.replace(/\/+$/, '') : null
  }

  /** Local backups, most recent first. */
  async list(): Promise<string[]> {
    await mkdir(this.directory, { recursive: true })
    return sortedBackups(await readdir(this.directory))
  }

  /** Backups on the off-site remote, most recent first. */
  async listRemote(): Promise<string[]> {
    const remote = this.requireRemote()
    const output = await this.tool('rclone', ['lsf', '--dirs-only', remote])
    return sortedBackups(output.split('\n').map((line) => line.trim().replace(/\/$/, '')))
  }

  /**
   * Writes a new backup in a hidden directory renamed once complete, so a
   * half-written backup is never taken for a real one. Returns its name.
   *
   * The attachment files are archived first, then the database is dumped
   * (one consistent snapshot), then the files written in between go into a
   * second archive. A file removed in between stays in the backup unused;
   * a file added in between is in it too, so every attachment row of the
   * dump finds its file.
   *
   * Refused when the backups would lie among the attachment files (issue #430).
   */
  async create(now: Date = new Date()): Promise<string> {
    await this.refuseBackupsInsideAttachments()
    await mkdir(this.directory, { recursive: true })
    await this.removeLeftovers(this.directory)
    const name = backupName(now)
    const pending = join(this.directory, `.${name}.tmp`)
    await mkdir(pending)
    try {
      const root = this.attachments.root
      await mkdir(root, { recursive: true })
      const archiveStart = Date.now()
      await this.tool('tar', ['-czf', join(pending, attachmentsFile), '-C', root, '.'], {
        output: false,
      })
      await this.tool('pg_dump', [
        ...this.connectionArgs(),
        '--format=custom',
        '--no-owner',
        ...tablesWithoutData.map((table) => `--exclude-table-data=${table}`),
        `--file=${join(pending, databaseFile)}`,
      ])
      const late = await this.filesChangedSince(root, archiveStart - lateFileMarginMs)
      if (late.length > 0) {
        await this.tool('tar', ['-czf', join(pending, lateAttachmentsFile), '-C', root, ...late], {
          output: false,
        })
      }
      await rename(pending, join(this.directory, name))
    } catch (error) {
      await rm(pending, { recursive: true, force: true })
      throw error
    }
    logger.info({ backup: name }, 'backup created')
    return name
  }

  /** Real paths are compared, as in `restore`: a symbolic link must not hide the layout. */
  private async refuseBackupsInsideAttachments(): Promise<void> {
    const root = this.attachments.root
    const [directory, realRoot] = await Promise.all([
      resolveRealPath(this.directory),
      resolveRealPath(root),
    ])
    if (isWithin(directory, realRoot)) {
      throw new BackupInsideAttachmentsError(this.directory, root)
    }
  }

  /** Removes the local backups beyond the retention (`backup_retention.ts`). */
  async rotate(): Promise<RotationOutcome> {
    const names = await this.list()
    const removed = backupsToRemove(names)
    for (const name of removed) {
      await rm(join(this.directory, name), { recursive: true, force: true })
    }
    const kept = names.filter((name) => !removed.includes(name))
    logger.info({ kept: kept.length, removed: removed.length }, 'backups rotated')
    return { kept, removed }
  }

  /**
   * Copies every local backup to the off-site remote (rclone skips the files
   * already there, so a copy that failed on an earlier run is completed),
   * then applies the retention to the remote's own list. Never a mirror
   * (`rclone sync`): an empty local directory must not wipe the off-site
   * copies, and the retention always keeps the latest ones there. Returns
   * null without `BACKUP_RCLONE_REMOTE`; throws when a copy failed, after
   * trying the others.
   */
  async offsite(): Promise<OffsiteOutcome | null> {
    const remote = this.remote
    if (remote === null) {
      return null
    }
    const local = await this.list()
    const copies = await this.inTurn(local.toReversed(), (name) =>
      this.tool('rclone', ['copy', join(this.directory, name), remotePath(remote, name)])
    )
    const remoteBackups = await this.listRemote()
    const purges = await this.inTurn(backupsToRemove(remoteBackups), (old) =>
      this.tool('rclone', ['purge', remotePath(remote, old)])
    )
    for (const { name, error } of purges.failed) {
      logger.warn({ backup: name, err: error }, 'off-site backup not removed')
    }
    const outcome: OffsiteOutcome = {
      copied: copies.done,
      removed: purges.done,
      failed: copies.failed.map(({ name }) => name),
    }
    logger.info(
      { copied: outcome.copied.length, removed: outcome.removed.length, failed: outcome.failed },
      'backups copied off-site'
    )
    if (copies.failed.length > 0) {
      throw copies.failed[0]!.error
    }
    return outcome
  }

  /**
   * Runs `action` on each name, one after the other (one rclone transfer at
   * a time), and sorts the names by outcome instead of stopping at the
   * first failure.
   */
  private async inTurn(
    names: string[],
    action: (name: string) => Promise<unknown>
  ): Promise<InTurnOutcome> {
    const done: string[] = []
    const failed: InTurnOutcome['failed'] = []
    for (const name of names) {
      try {
        await action(name)
        done.push(name)
      } catch (error) {
        failed.push({ name, error })
      }
    }
    return { done, failed }
  }

  /**
   * Restores a backup over the current database and attachment files. The
   * app and the worker must be stopped first (`backup:restore` says so).
   *
   * Nothing is erased until both archives have been read in full: the dump
   * is turned into SQL and the files are extracted next to the current ones.
   * The database is then replaced in one transaction: the whole `public`
   * schema is dropped first, so tables of later migrations go too and the
   * migrations of the running version apply again cleanly. Last, the
   * extracted files take the place of the current ones.
   */
  async restore(name: string, options: { fromRemote?: boolean } = {}): Promise<void> {
    const root = this.attachments.root
    // Emptying the root must never take the app or the local backups with it,
    // even through a symbolic link: real paths are compared.
    const [target, ...protectedPaths] = await Promise.all(
      [root, app.makePath(), this.directory].map((path) => resolveRealPath(path))
    )
    if (isUnsafeRestoreRoot(target, protectedPaths)) {
      throw new BackupUnsafeRootError(root)
    }
    if (options.fromRemote) {
      await this.fetchRemote(name)
    }
    const backup = await this.existing(name)
    await mkdir(root, { recursive: true })
    await this.removeLeftovers(root)
    const work = join(this.directory, `.restore-${name}.tmp`)
    const files = join(root, `.restore-${name}.tmp`)
    await rm(work, { recursive: true, force: true })
    await mkdir(work)
    await mkdir(files)
    try {
      const sql = join(work, 'database.sql')
      await this.unpack(backup, { sql, files })
      await this.replaceDatabase(sql)
      await this.replaceAttachments(root, files)
    } finally {
      await rm(work, { recursive: true, force: true })
      await rm(files, { recursive: true, force: true })
    }
    logger.info({ backup: name }, 'backup restored')
  }

  /**
   * Reads both archives of a backup in full, erasing nothing: the dump into
   * a SQL file (a truncated dump fails here), the files into a directory.
   */
  private async unpack(backup: string, into: { sql: string; files: string }): Promise<void> {
    await this.tool('pg_restore', ['--no-owner', `--file=${into.sql}`, join(backup, databaseFile)])
    await this.tool('tar', ['-xzf', join(backup, attachmentsFile), '-C', into.files], {
      output: false,
    })
    const late = join(backup, lateAttachmentsFile)
    if (await this.isFile(late)) {
      await this.tool('tar', ['-xzf', late, '-C', into.files], { output: false })
    }
  }

  /**
   * Replaces the whole `public` schema with the SQL of a backup, in one
   * transaction: tables of later migrations go too, and any error leaves
   * the database as it was.
   */
  private async replaceDatabase(sql: string): Promise<void> {
    await this.tool('psql', [
      ...this.connectionArgs(),
      '--no-psqlrc',
      '--quiet',
      '--single-transaction',
      '--set=ON_ERROR_STOP=1',
      '--command=DROP SCHEMA public CASCADE',
      '--command=CREATE SCHEMA public',
      `--file=${sql}`,
    ])
  }

  /** Puts the extracted files in place of the current ones (same disk: renames). */
  private async replaceAttachments(root: string, files: string): Promise<void> {
    const staging = relative(root, files)
    for (const entry of await readdir(root)) {
      if (entry !== staging) {
        await rm(join(root, entry), { recursive: true, force: true })
      }
    }
    for (const entry of await readdir(files)) {
      await rename(join(files, entry), join(root, entry))
    }
  }

  /** Fetches an off-site backup into a hidden directory, renamed once complete. */
  private async fetchRemote(name: string): Promise<void> {
    const remote = this.requireRemote()
    const remoteBackups = await this.listRemote()
    if (!remoteBackups.includes(name)) {
      throw new BackupNotFoundError(name)
    }
    await mkdir(this.directory, { recursive: true })
    const pending = join(this.directory, `.${name}.tmp`)
    await rm(pending, { recursive: true, force: true })
    try {
      await this.tool('rclone', ['copy', remotePath(remote, name), pending])
      await rm(join(this.directory, name), { recursive: true, force: true })
      await rename(pending, join(this.directory, name))
    } catch (error) {
      await rm(pending, { recursive: true, force: true })
      throw error
    }
  }

  /** The directory of a local backup, or `BackupNotFoundError`. */
  private async existing(name: string): Promise<string> {
    const localBackups = await this.list()
    if (!localBackups.includes(name)) {
      throw new BackupNotFoundError(name)
    }
    const path = join(this.directory, name)
    const info = await stat(path)
    if (!info.isDirectory()) {
      throw new BackupNotFoundError(name)
    }
    return path
  }

  /** Relative paths of the files under `root` modified at or after `since`. */
  private async filesChangedSince(root: string, since: number): Promise<string[]> {
    const entries = await readdir(root, { recursive: true, withFileTypes: true })
    const paths = entries
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
    const times = await Promise.all(
      paths.map((path) =>
        stat(path).then(
          (info) => info.mtimeMs,
          () => null
        )
      )
    )
    return paths
      .filter((_, index) => (times[index] ?? -1) >= since)
      .map((path) => `./${relative(root, path)}`)
  }

  private async isFile(path: string): Promise<boolean> {
    const info = await stat(path).catch(() => null)
    return info?.isFile() ?? false
  }

  /** Hidden directories of runs that stopped half-way (crash, full disk). */
  private async removeLeftovers(directory: string): Promise<void> {
    const entries = await readdir(directory)
    for (const entry of entries.filter(isBackupLeftover)) {
      await rm(join(directory, entry), { recursive: true, force: true })
    }
  }

  private requireRemote(): string {
    const remote = this.remote
    if (remote === null) {
      throw new BackupRemoteMissingError()
    }
    return remote
  }

  private connectionArgs(): string[] {
    return [
      `--host=${env.get('DB_HOST')}`,
      `--port=${env.get('DB_PORT')}`,
      `--username=${env.get('DB_USER')}`,
      `--dbname=${env.get('DB_DATABASE')}`,
      '--no-password',
    ]
  }

  /**
   * Runs a tool and returns its output; its error output becomes a
   * `BackupCommandError`. With `output: false` the output is discarded as it
   * comes (a `tar` listing of many files would not fit in memory).
   */
  private async tool(
    command: string,
    args: string[],
    options: { output?: boolean } = {}
  ): Promise<string> {
    const password = env.get('DB_PASSWORD')
    const toolEnv = {
      ...process.env,
      ...(password && postgresTools.has(command) ? { PGPASSWORD: password } : {}),
    }
    if (options.output === false) {
      return this.toolWithoutOutput(command, args, toolEnv)
    }
    try {
      const { stdout } = await run(command, args, { env: toolEnv, maxBuffer: 64 * 1024 * 1024 })
      return stdout
    } catch (error) {
      const failure = error as { stderr?: string; message: string }
      throw new BackupCommandError(command, failure.stderr || failure.message)
    }
  }

  private toolWithoutOutput(
    command: string,
    args: string[],
    toolEnv: NodeJS.ProcessEnv
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = spawn(command, args, { env: toolEnv, stdio: ['ignore', 'ignore', 'pipe'] })
      let stderr = ''
      child.stderr.on('data', (chunk: Buffer) => {
        stderr = (stderr + chunk.toString()).slice(-4000)
      })
      child.on('error', (error) => reject(new BackupCommandError(command, error.message)))
      child.on('close', (code) => {
        if (code === 0) {
          resolve('')
        } else {
          reject(new BackupCommandError(command, stderr || `exited with code ${code}`))
        }
      })
    })
  }
}
