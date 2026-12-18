import { execFile } from 'node:child_process'
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { promisify } from 'node:util'
import { inject } from '@adonisjs/core'
import app from '@adonisjs/core/services/app'
import logger from '@adonisjs/core/services/logger'
import env from '#start/env'
import AttachmentStorage from '#services/attachment_storage'
import { backupName, backupsToRemove, sortedBackups } from '#helpers/backup_retention'
import {
  BackupCommandError,
  BackupNotFoundError,
  BackupRemoteMissingError,
} from '#exceptions/backup_errors'

const run = promisify(execFile)

/** File of the database in a backup (`pg_dump` custom format). */
export const databaseFile = 'database.dump'

/** File of the attachment files in a backup (gzipped tar). */
export const attachmentsFile = 'attachments.tar.gz'

/** `remote:path/name`, or `remote:name` for the root of a remote (`offsite:`). */
export function remotePath(remote: string, name: string): string {
  return remote.endsWith(':') ? `${remote}${name}` : `${remote}/${name}`
}

export interface RotationOutcome {
  kept: string[]
  removed: string[]
}

/**
 * Backups of the database and the attachment files (SPEC §11.16, issue
 * #220): one directory per run under `BACKUP_DIR`, rotated, and copied to an
 * off-site rclone remote when `BACKUP_RCLONE_REMOTE` is set. Runs the
 * PostgreSQL client tools, `tar` and `rclone` as programs, never through a
 * shell; the database password reaches them through their environment only.
 */
@inject()
export default class BackupService {
  constructor(private readonly attachments: AttachmentStorage) {}

  /** Read on every call so that tests can point it to a temporary directory. */
  get directory(): string {
    const dir = env.get('BACKUP_DIR') ?? 'storage/backups'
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
   * Writes a new backup: the database dump and the attachment files, in a
   * hidden directory renamed once complete, so a half-written backup is
   * never taken for a real one. Returns its name.
   */
  async create(now: Date = new Date()): Promise<string> {
    await mkdir(this.directory, { recursive: true })
    await this.removeLeftovers()
    const name = backupName(now)
    const pending = join(this.directory, `.${name}.tmp`)
    await mkdir(pending)
    try {
      await this.tool('pg_dump', [
        ...this.connectionArgs(),
        '--format=custom',
        '--no-owner',
        `--file=${join(pending, databaseFile)}`,
      ])
      await mkdir(this.attachments.root, { recursive: true })
      await this.tool('tar', [
        '-czf',
        join(pending, attachmentsFile),
        '-C',
        this.attachments.root,
        '.',
      ])
      await rename(pending, join(this.directory, name))
    } catch (error) {
      await rm(pending, { recursive: true, force: true })
      throw error
    }
    logger.info({ backup: name }, 'backup created')
    return name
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
   * Copies a backup to the off-site remote and removes there, by name, the
   * backups the rotation removed here. Never a mirror (`rclone sync`): an
   * empty local directory must not wipe the off-site copies. Does nothing
   * without `BACKUP_RCLONE_REMOTE`.
   */
  async offsite(name: string, removed: string[] = []): Promise<boolean> {
    const remote = this.remote
    if (remote === null) {
      return false
    }
    await this.tool('rclone', ['copy', join(this.directory, name), remotePath(remote, name)])
    for (const old of removed) {
      await this.tool('rclone', ['purge', remotePath(remote, old)]).catch((error: unknown) => {
        logger.warn({ backup: old, err: error }, 'off-site backup not removed')
      })
    }
    logger.info({ backup: name, removed: removed.length }, 'backup copied off-site')
    return true
  }

  /**
   * Restores a backup over the current database and attachment files. Both
   * archives are checked before anything is erased. The app and the worker
   * must be stopped first (`backup:restore` says so).
   */
  async restore(name: string, options: { fromRemote?: boolean } = {}): Promise<void> {
    if (options.fromRemote) {
      await this.fetchRemote(name)
    }
    const backup = await this.existing(name)
    const dump = join(backup, databaseFile)
    const archive = join(backup, attachmentsFile)
    await this.tool('pg_restore', ['--list', dump])
    await this.tool('tar', ['-tzf', archive])

    await this.tool('pg_restore', [
      ...this.connectionArgs(),
      '--clean',
      '--if-exists',
      '--no-owner',
      '--single-transaction',
      '--exit-on-error',
      dump,
    ])
    const root = this.attachments.root
    await mkdir(root, { recursive: true })
    for (const entry of await readdir(root)) {
      await rm(join(root, entry), { recursive: true, force: true })
    }
    await this.tool('tar', ['-xzf', archive, '-C', root])
    logger.info({ backup: name }, 'backup restored')
  }

  private async fetchRemote(name: string): Promise<void> {
    const remote = this.requireRemote()
    const remoteBackups = await this.listRemote()
    if (!remoteBackups.includes(name)) {
      throw new BackupNotFoundError(name)
    }
    await this.tool('rclone', ['copy', remotePath(remote, name), join(this.directory, name)])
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

  /** Hidden directories of runs that stopped half-way (crash, full disk). */
  private async removeLeftovers(): Promise<void> {
    const entries = await readdir(this.directory)
    for (const entry of entries.filter((name) => name.startsWith('.') && name.endsWith('.tmp'))) {
      await rm(join(this.directory, entry), { recursive: true, force: true })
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

  /** Runs a tool; its error output becomes a `BackupCommandError`. */
  private async tool(command: string, args: string[]): Promise<string> {
    const password = env.get('DB_PASSWORD')
    try {
      const { stdout } = await run(command, args, {
        env: { ...process.env, ...(password ? { PGPASSWORD: password } : {}) },
        maxBuffer: 64 * 1024 * 1024,
      })
      return stdout
    } catch (error) {
      const failure = error as { stderr?: string; message: string }
      throw new BackupCommandError(command, failure.stderr || failure.message)
    }
  }
}
