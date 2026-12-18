import { execFile } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import db from '@adonisjs/lucid/services/db'

const run = promisify(execFile)

/** Major version of a PostgreSQL client tool, or null when it is missing. */
async function toolMajor(tool: string): Promise<number | null> {
  try {
    const { stdout } = await run(tool, ['--version'])
    return Number(stdout.match(/(\d+)(?:\.\d+)?/)?.[1] ?? Number.NaN)
  } catch {
    return null
  }
}

/**
 * Why the backup tests cannot run here, or null when they can: `pg_dump`
 * only dumps a server of its own major version or older, `psql` replays the
 * dump, and `rclone` copies the backups off-site. On CI (`CI` set) a missing
 * tool fails the run instead: a broken install step must not skip the
 * backup tests unnoticed.
 */
export async function backupToolsMissing(): Promise<string | null> {
  const missing = await whyBackupToolsMissing()
  if (missing !== null && process.env.CI) {
    throw new Error(`Backup tests cannot run on CI: ${missing}`)
  }
  return missing
}

/** Writes an empty gzipped tar at `path`. */
export async function emptyArchive(path: string): Promise<void> {
  const empty = await mkdtemp(join(tmpdir(), 'calepin-empty-'))
  try {
    await run('tar', ['-czf', path, '-C', empty, '.'])
  } finally {
    await rm(empty, { recursive: true, force: true })
  }
}

async function whyBackupToolsMissing(): Promise<string | null> {
  const client = await toolMajor('pg_dump')
  if (client === null) {
    return 'pg_dump is not installed'
  }
  const { rows } = await db.rawQuery('SHOW server_version_num')
  const server = Math.floor(Number(rows[0].server_version_num) / 10_000)
  if (client < server) {
    return `pg_dump ${client} cannot dump PostgreSQL ${server}`
  }
  if ((await toolMajor('psql')) === null) {
    return 'psql is not installed'
  }
  try {
    await run('rclone', ['version'])
  } catch {
    return 'rclone is not installed'
  }
  return null
}
