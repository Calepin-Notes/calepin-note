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

const fence = /^ {0,3}(`{3,}|~{3,})/
const taskLine = /^\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s+\[([ xX])\]\s*(.*)$/

/** Whether a line opens or closes a fenced code block. */
export function isFenceLine(line: string): boolean {
  return fence.test(line)
}

/** For each line, whether it belongs to a fenced code block (its fences included). */
export function fencedLines(lines: readonly string[]): boolean[] {
  return lines.reduce<{ open: boolean; flags: boolean[] }>(
    (scan, text) => {
      const isFence = isFenceLine(text)
      // Appended in place: copying the list on every line would be quadratic on long notes.
      scan.flags.push(scan.open || isFence)
      return { open: isFence ? !scan.open : scan.open, flags: scan.flags }
    },
    { open: false, flags: [] }
  ).flags
}

/** Tasks of a Markdown body, outside fenced code blocks. */
export function markdownTasks(body: string): MarkdownTask[] {
  const lines = body.split('\n')
  const fenced = fencedLines(lines)
  return lines.flatMap((text, index) => {
    const match = fenced[index] ? null : taskLine.exec(text)
    return match ? [{ line: index + 1, text: (match[2] ?? '').trim(), done: match[1] !== ' ' }] : []
  })
}

function doneCounts(body: string): Map<string, number> {
  return markdownTasks(body)
    .filter((task) => task.done)
    .reduce((counts, task) => counts.set(task.text, (counts.get(task.text) ?? 0) + 1), new Map<string, number>())
}

/**
 * Number of tasks that are checked in `after` and were not in `before`,
 * matched by their text: moving or reordering checked tasks counts nothing,
 * checking an existing task or adding an already checked one counts one.
 * Unchecking never counts negatively.
 */
export function countNewlyCheckedTasks(before: string, after: string): number {
  const previous = doneCounts(before)
  return [...doneCounts(after)].reduce(
    (total, [text, count]) => total + Math.max(0, count - (previous.get(text) ?? 0)),
    0
  )
}
