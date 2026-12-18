/**
 * Names and retention of the backups (`BackupService`): one directory per
 * run, named after its UTC time so that names sort by date.
 */

/** `2026-12-18T023000Z`: a UTC timestamp that is also a safe directory name. */
const backupNamePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})(\d{2})Z$/

/** Most recent backups always kept. */
export const dailyBackupsKept = 7

/** Sundays whose latest backup is also kept, most recent first. */
export const weeklyBackupsKept = 4

/** The name of a backup taken at `date`. */
export function backupName(date: Date): string {
  const iso = date.toISOString()
  return `${iso.slice(0, 10)}T${iso.slice(11, 13)}${iso.slice(14, 16)}${iso.slice(17, 19)}Z`
}

/** When the backup was taken, or null for a name that is not a backup. */
export function backupDate(name: string): Date | null {
  const parts = name.match(backupNamePattern)
  if (!parts) {
    return null
  }
  const [, year, month, day, hours, minutes, seconds] = parts.map(Number)
  const date = new Date(Date.UTC(year!, month! - 1, day!, hours, minutes, seconds))
  return backupName(date) === name ? date : null
}

/** The backup names among `names`, most recent first. */
export function sortedBackups(names: string[]): string[] {
  return names.filter((name) => backupDate(name) !== null).sort((a, b) => b.localeCompare(a))
}

/**
 * The backups to keep: the 7 most recent, and the latest of each of the 4
 * most recent Sundays (UTC) that have one. Names that are not backups are
 * never returned, and never to be removed either: see `backupsToRemove`.
 */
export function backupsToKeep(names: string[]): string[] {
  const backups = sortedBackups(names)
  const kept = new Set(backups.slice(0, dailyBackupsKept))
  const sundays = new Set<string>()
  for (const name of backups) {
    if (sundays.size === weeklyBackupsKept) {
      break
    }
    const day = name.slice(0, 10)
    if (backupDate(name)!.getUTCDay() === 0 && !sundays.has(day)) {
      sundays.add(day)
      kept.add(name)
    }
  }
  return backups.filter((name) => kept.has(name))
}

/** The backups beyond the retention, oldest last. */
export function backupsToRemove(names: string[]): string[] {
  const kept = new Set(backupsToKeep(names))
  return sortedBackups(names).filter((name) => !kept.has(name))
}
