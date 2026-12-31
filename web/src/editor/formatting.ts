import { EditorSelection, type ChangeSpec, type EditorState, type StateCommand } from '@codemirror/state'
import { applyLineKind, type LineKind } from '@/helpers/line_prefix'
import {
  commonKind,
  conversionEdits,
  selectedItems,
  type ItemLines,
  type ListKind,
} from '@/helpers/list_conversion'
import type { AlertType } from '@/markdown/env'
import { listAt, noteLists } from '@/markdown/lists'

/**
 * Formatting commands of the editor (SPEC §8.2): shared by the keyboard
 * shortcuts, the floating selection toolbar and the slash commands.
 */

/** Wraps each selection in `open`/`close`, or unwraps it when already wrapped. */
export function toggleInline(open: string, close = open): StateCommand {
  return ({ state, dispatch }) => {
    const transaction = state.changeByRange((range) => {
      const before = state.sliceDoc(range.from - open.length, range.from)
      const after = state.sliceDoc(range.to, range.to + close.length)
      if (before === open && after === close) {
        return {
          changes: [
            { from: range.from - open.length, to: range.from },
            { from: range.to, to: range.to + close.length },
          ],
          range: EditorSelection.range(range.from - open.length, range.to - open.length),
        }
      }
      return {
        changes: [
          { from: range.from, insert: open },
          { from: range.to, insert: close },
        ],
        range: EditorSelection.range(range.from + open.length, range.to + open.length),
      }
    })
    dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input.format' }))
    return true
  }
}

export const toggleBold = toggleInline('**')
export const toggleItalic = toggleInline('*')
export const toggleCode = toggleInline('`')
export const toggleHighlight = toggleInline('<mark>', '</mark>')

/** Numbers of the lines touched by the selection, each once, in order. */
export function selectedLineNumbers(state: EditorState): number[] {
  const numbers = state.selection.ranges.flatMap((range) => {
    const first = state.doc.lineAt(range.from).number
    const last = state.doc.lineAt(range.to).number
    return Array.from({ length: last - first + 1 }, (_, offset) => first + offset)
  })
  return [...new Set(numbers)].sort((a, b) => a - b)
}

/** Turns the selected lines into headings, list items, tasks or quotes (toggle). */
export function setLineKind(kind: LineKind): StateCommand {
  return ({ state, dispatch }) => {
    const changes: ChangeSpec[] = selectedLineNumbers(state).map((number, index) => {
      const line = state.doc.line(number)
      return { from: line.from, to: line.to, insert: applyLineKind(line.text, kind, index) }
    })
    const changeSet = state.changes(changes)
    const head = changeSet.mapPos(state.doc.lineAt(state.selection.main.head).to, 1)
    dispatch(state.update({ changes: changeSet, selection: { anchor: head }, userEvent: 'input.format' }))
    return true
  }
}

/** Items a list command works on: the whole list around a lone cursor, the selected lines otherwise. */
function itemsToConvert(
  state: EditorState,
  body: string,
  lines: string[]
): { items: ItemLines[]; whole: boolean } {
  const selected = selectedLineNumbers(state).map((number) => number - 1)
  const [line = 0] = selected
  const isCursor = state.selection.ranges.length === 1 && state.selection.main.empty
  const list = isCursor ? listAt(body, line) : null
  if (list) return { items: list.items, whole: true }
  // An empty line is where a list starts being typed: it takes the marker.
  if (isCursor) return { items: [{ start: line, end: line + 1 }], whole: false }
  const items = noteLists(body).flatMap((found) => found.items)
  return { items: selectedItems(lines, items, selected), whole: false }
}

/**
 * Turns a list into another kind: all of it when the cursor is in it, only
 * the selected lines when there is a selection. Already of that kind, they
 * lose their markers (toggle).
 */
export function convertList(kind: ListKind): StateCommand {
  return ({ state, dispatch }) => {
    const body = state.doc.toString()
    const lines = body.split('\n')
    const { items, whole } = itemsToConvert(state, body, lines)
    if (items.length === 0) return false
    const target = commonKind(lines, items) === kind ? 'plain' : kind
    const changes = state.changes(
      conversionEdits(lines, items, target, { paragraphs: whole }).map((edit) => {
        const start = state.doc.line(edit.line + 1).from
        return { from: start + edit.from, to: start + edit.to, insert: edit.insert }
      })
    )
    dispatch(state.update({ changes, selection: state.selection.map(changes, 1), userEvent: 'input.format' }))
    return true
  }
}

/** Wraps the selection in a link and puts the cursor where the URL goes. */
export const insertLink: StateCommand = ({ state, dispatch }) => {
  const transaction = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to)
    const insert = `[${text}]()`
    const cursor = range.empty ? range.from + 1 : range.from + insert.length - 1
    return { changes: { from: range.from, to: range.to, insert }, range: EditorSelection.cursor(cursor) }
  })
  dispatch(state.update(transaction, { userEvent: 'input.format' }))
  return true
}

/** Turns the selected lines into a GitHub alert, or opens an empty one. */
export function insertAlert(type: AlertType): StateCommand {
  return ({ state, dispatch }) => {
    const numbers = selectedLineNumbers(state)
    const first = state.doc.line(numbers[0] ?? 1)
    const last = state.doc.line(numbers.at(-1) ?? 1)
    const body = state
      .sliceDoc(first.from, last.to)
      .split('\n')
      .map((line) => `> ${line}`.trimEnd())
    const insert = [
      `> [!${type.toUpperCase()}]`,
      ...(body.length === 1 && body[0] === '>' ? ['> '] : body),
    ].join('\n')
    dispatch(
      state.update({
        changes: { from: first.from, to: last.to, insert },
        selection: { anchor: first.from + insert.length },
        userEvent: 'input.format',
      })
    )
    return true
  }
}

/** Inserts text at each cursor, replacing the selection; `cursorOffset` places the cursor inside. */
export function insertSnippet(text: string, cursorOffset = text.length): StateCommand {
  return ({ state, dispatch }) => {
    const transaction = state.changeByRange((range) => ({
      changes: { from: range.from, to: range.to, insert: text },
      range: EditorSelection.cursor(range.from + cursorOffset),
    }))
    dispatch(state.update(transaction, { scrollIntoView: true, userEvent: 'input' }))
    return true
  }
}
