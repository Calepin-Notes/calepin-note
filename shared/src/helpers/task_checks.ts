import { fencedLines } from './code_fences.js'

/**
 * Tasks of a Markdown body (`- [ ] …`) and what one version of a note
 * checked compared with the previous one (SPEC §8.4, activity statistics).
 */

export interface MarkdownTask {
  /** 1-based line number in the body. */
  line: number
  text: string
  done: boolean
}

const taskLine = /^\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s+\[([ xX])\]\s*(.*)$/

/** Tasks of a Markdown body, outside fenced code blocks. */
export function markdownTasks(body: string): MarkdownTask[] {
  const lines = body.split('\n')
  const fenced = fencedLines(lines)
  return lines.flatMap((text, index) => {
    const match = fenced[index] ? null : taskLine.exec(text)
    return match
      ? [
          {
            line: index + 1,
            text: (match[2] ?? '').trim(),
            done: match[1] !== ' ',
          },
        ]
      : []
  })
}

/** Occurrences of each task text of a body, by state. */
interface TaskCounts {
  open: Map<string, number>
  done: Map<string, number>
}

function taskCounts(body: string): TaskCounts {
  const counts: TaskCounts = { open: new Map(), done: new Map() }
  for (const { text, done } of markdownTasks(body)) {
    const state = done ? counts.done : counts.open
    state.set(text, (state.get(text) ?? 0) + 1)
  }
  return counts
}

/** What happened to the checked tasks between two versions of a note, by task text. */
export interface TaskChanges {
  /** Open tasks that became checked. */
  checked: string[]
  /** Tasks that appeared already checked. */
  added: string[]
  /** Checked tasks that became open again. */
  unchecked: string[]
  /** Checked tasks that disappeared. */
  removed: string[]
}

/** Occurrences of each text that grew from `from` to `to`. */
function growth(from: Map<string, number>, to: Map<string, number>): Map<string, number> {
  return new Map(
    [...to].map(([text, count]) => [text, Math.max(0, count - (from.get(text) ?? 0))] as const)
  )
}

/** `growing` split between the texts `shrinking` explains and the others. */
function split(growing: Map<string, number>, shrinking: Map<string, number>) {
  const known: string[] = []
  const unknown: string[] = []
  for (const [text, count] of growing) {
    const explained = Math.min(count, shrinking.get(text) ?? 0)
    known.push(...Array.from({ length: explained }, () => text))
    unknown.push(...Array.from({ length: count - explained }, () => text))
  }
  return { known, unknown }
}

/**
 * What a change did to the checked tasks of a note, matched by their text:
 * moving or reordering them is no change. A checked task that disappears
 * while another appears already checked is the same task with a new text
 * (the user corrected its wording): neither is listed.
 */
export function taskChanges(before: string, after: string): TaskChanges {
  if (before === after) {
    return { checked: [], added: [], unchecked: [], removed: [] }
  }
  const [previous, next] = [taskCounts(before), taskCounts(after)]
  const gained = split(growth(previous.done, next.done), growth(next.open, previous.open))
  const lost = split(growth(next.done, previous.done), growth(previous.open, next.open))
  const reworded = Math.min(gained.unknown.length, lost.unknown.length)
  return {
    checked: gained.known,
    added: gained.unknown.slice(reworded),
    unchecked: lost.known,
    removed: lost.unknown.slice(reworded),
  }
}

/**
 * Number of tasks that are checked in `after` and were not in `before`:
 * checking an existing task or adding an already checked one counts one,
 * rewording a checked task counts nothing (`taskChanges`). Unchecking never
 * counts negatively.
 */
export function countNewlyCheckedTasks(before: string, after: string): number {
  const { checked, added } = taskChanges(before, after)
  return checked.length + added.length
}
