/**
 * Names and retention of the backups (`BackupService`): one directory per
 * run, named after its UTC time so that names sort by date.
 */

/** `2026-12-18T023000Z`: a UTC timestamp that is also a safe directory name. */
const backupNamePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})(\d{2})Z$/

/** Most recent days whose latest backup is always kept. */
export const dailyBackupsKept = 7

/** Sundays whose latest backup is also kept, most recent first. */
export const weeklyBackupsKept = 4

/** Hidden directory of a run that stopped half-way: `.<name>.tmp`. */
const leftoverPattern = /^\..+\.tmp$/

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

/** Whether an entry is the hidden directory of a run that stopped half-way. */
export function isBackupLeftover(name: string): boolean {
  return leftoverPattern.test(name)
}

/** The latest backup of each UTC day among `names`, most recent first. */
export function latestOfEachDay(names: string[]): string[] {
  const backups = sortedBackups(names)
  return backups.filter(
    (name, index) => index === 0 || backups[index - 1]!.slice(0, 10) !== name.slice(0, 10)
  )
}

/**
 * The backups to keep: the latest of each of the 7 most recent days that
 * have one, and the latest of each of the 4 most recent Sundays (UTC) that
 * have one. Counting days, not backups, a few manual runs (`backup:run`)
 * never push the nightly ones out. Names that are not backups are never
 * returned, and never to be removed either: see `backupsToRemove`.
 */
export function backupsToKeep(names: string[]): string[] {
  const days = latestOfEachDay(names)
  const sundays = days.filter((name) => backupDate(name)!.getUTCDay() === 0)
  const kept = new Set([...days.slice(0, dailyBackupsKept), ...sundays.slice(0, weeklyBackupsKept)])
  return days.filter((name) => kept.has(name))
}

/** The backups beyond the retention, oldest last. */
export function backupsToRemove(names: string[]): string[] {
  const kept = new Set(backupsToKeep(names))
  return sortedBackups(names).filter((name) => !kept.has(name))
}
