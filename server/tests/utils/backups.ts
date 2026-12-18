import { execFile } from 'node:child_process'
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
 * only dumps a server of its own major version or older, and `rclone`
 * copies the backups off-site.
 */
export async function backupToolsMissing(): Promise<string | null> {
  const client = await toolMajor('pg_dump')
  if (client === null) {
    return 'pg_dump is not installed'
  }
  const { rows } = await db.rawQuery('SHOW server_version_num')
  const server = Math.floor(Number(rows[0].server_version_num) / 10_000)
  if (client < server) {
    return `pg_dump ${client} cannot dump PostgreSQL ${server}`
  }
  try {
    await run('rclone', ['version'])
  } catch {
    return 'rclone is not installed'
  }
  return null
}
