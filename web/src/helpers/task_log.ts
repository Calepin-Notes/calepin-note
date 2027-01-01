import {
  markdownTasks,
  maxLoggedTaskChecks,
  taskChanges,
  type LoggedTaskChecks,
  type TaskChanges,
} from '@calepin/shared'

/**
 * What each local write of a note did to its checked tasks, kept with its
 * outbox entry until the push (docs/sync-protocol.md "Tâches cochées"): the
 * mutation carries the final body only, which cannot tell on which day each
 * task was checked.
 */
export interface TaskLogEntry extends TaskChanges {
  /** When the write was made, by the clock of the device. */
  at: string
}

/** Log of one write. A note that did not exist yet (`before` undefined) logs nothing. */
export function taskLog(before: string | undefined, after: string, at: string): TaskLogEntry[] {
  if (before === undefined) return []
  const changes = taskChanges(before, after)
  const changed = Object.values(changes).some((texts: string[]) => texts.length > 0)
  return changed ? [{ ...changes, at }] : []
}

/**
 * Log of several entries of one note, in order. `undefined` when an entry
 * has none (queued by an earlier version of the app): the server then
 * compares the bodies itself.
 */
export function mergeTaskLogs(entries: readonly { task_log?: TaskLogEntry[] }[]): TaskLogEntry[] | undefined {
  const logs = entries.flatMap((entry) => (entry.task_log ? [entry.task_log] : []))
  return logs.length === entries.length ? logs.flat() : undefined
}

/** The log without the checks of tasks that `body` already has checked. */
export function withoutTasksDone(log: readonly TaskLogEntry[], body: string): TaskLogEntry[] {
  const done = new Set(markdownTasks(body).flatMap((task) => (task.done ? [task.text] : [])))
  const kept = (texts: readonly string[]) => texts.filter((text) => !done.has(text))
  return log.map((entry) => ({ ...entry, checked: kept(entry.checked), added: kept(entry.added) }))
}

interface PendingCheck {
  text: string
  at: string
}

/** The items left once each of `texts` has taken out the last item it names. */
function withoutLast<T>(items: readonly T[], texts: readonly string[], textOf: (item: T) => string): T[] {
  return texts.reduce<T[]>(
    (left, text) => {
      const index = left.findLastIndex((item) => textOf(item) === text)
      return index === -1 ? left : left.toSpliced(index, 1)
    },
    [...items]
  )
}

/**
 * Checks to send for a log: a task unchecked since does not count, nor does
 * a checked task that disappeared and came back (cut and pasted, undone).
 */
export function loggedTaskChecks(log: readonly TaskLogEntry[]): LoggedTaskChecks[] {
  const { checks } = log.reduce<{ checks: PendingCheck[]; removed: string[] }>(
    (state, entry) => {
      const added = withoutLast(entry.added, state.removed, (text) => text)
      const left = withoutLast(state.checks, entry.unchecked, (check) => check.text)
      const made = [...entry.checked, ...added].map((text) => ({ text, at: entry.at }))
      const removed = [...withoutLast(state.removed, entry.added, (text) => text), ...entry.removed]
      return { checks: [...left, ...made], removed }
    },
    { checks: [], removed: [] }
  )
  return [...Map.groupBy(checks, (check) => check.at)]
    .map(([at, items]) => ({ at, count: items.length }))
    .slice(-maxLoggedTaskChecks)
}
