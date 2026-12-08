import type { EditorState, StateCommand } from '@codemirror/state'
import { changeCase, joinLines, nextCase, sortLines } from '@/helpers/line_commands'
import { selectedLineNumbers } from './formatting'

/**
 * Line commands not built into CodeMirror (SPEC §8.2): join, sort and
 * change case. Duplicate, move, select all occurrences and comment come
 * from @codemirror/commands and @codemirror/search.
 */
function lineSpan(state: EditorState): { from: number; to: number; lines: string[] } {
  const numbers = selectedLineNumbers(state)
  const from = state.doc.line(numbers[0] ?? 1).from
  const to = state.doc.line(numbers.at(-1) ?? 1).to
  return { from, to, lines: state.sliceDoc(from, to).split('\n') }
}

/** Joins the selected lines (or the current line with the next one). */
export const joinSelectedLines: StateCommand = ({ state, dispatch }) => {
  const span = lineSpan(state)
  const end = span.lines.length === 1 && span.to < state.doc.length ? state.doc.lineAt(span.to + 1).to : span.to
  const lines = state.sliceDoc(span.from, end).split('\n')
  if (lines.length < 2) return false
  const insert = joinLines(lines)
  dispatch(
    state.update({
      changes: { from: span.from, to: end, insert },
      selection: { anchor: span.from + insert.length },
      userEvent: 'input',
    })
  )
  return true
}

export function sortSelectedLines(locale: () => string): StateCommand {
  return ({ state, dispatch }) => {
    const span = lineSpan(state)
    if (span.lines.length < 2) return false
    const insert = sortLines(span.lines, locale()).join('\n')
    dispatch(state.update({ changes: { from: span.from, to: span.to, insert }, userEvent: 'input' }))
    return true
  }
}

/** Steps the selection's case through lower, upper and title case (the word under an empty cursor). */
export function cycleCase(locale: () => string): StateCommand {
  return ({ state, dispatch }) => {
    const transaction = state.changeByRange((range) => {
      const word = range.empty ? state.wordAt(range.head) : range
      if (!word) return { range }
      const text = state.sliceDoc(word.from, word.to)
      const insert = changeCase(text, nextCase(text, locale()), locale())
      return { changes: { from: word.from, to: word.to, insert }, range: range.empty ? range : word }
    })
    dispatch(state.update(transaction, { userEvent: 'input' }))
    return true
  }
}
