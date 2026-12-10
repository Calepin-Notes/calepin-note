/**
 * Checking a task in the preview checks it in the Markdown source: the
 * task marker of the given line (1-based) flips between `[ ]` and `[x]`.
 * Returns the body unchanged when the line holds no task.
 */
const taskMarker = /^(\s*(?:>\s*)*(?:[-*+]|\d{1,9}[.)])\s+\[)([ xX])(\])/

export function toggleTaskLine(body: string, line: number): string {
  const lines = body.split('\n')
  const text = lines[line - 1]
  if (text === undefined || !taskMarker.test(text)) return body
  lines[line - 1] = text.replace(
    taskMarker,
    (_, open: string, mark: string, close: string) => `${open}${mark === ' ' ? 'x' : ' '}${close}`
  )
  return lines.join('\n')
}

/**
 * Tasks of a note body (`- [ ] …`), outside fenced code blocks, for the
 * command palette (SPEC §8.5). The parsing is the shared one, also used by
 * the server for the activity statistics.
 */
export { fencedLines, markdownTasks as noteTasks, type MarkdownTask as NoteTask } from '@calepin/shared'
