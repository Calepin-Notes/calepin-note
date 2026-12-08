import { Annotation, EditorState, type Extension, type Transaction, type TransactionSpec } from '@codemirror/state'
import { indentLess, indentMore } from '@codemirror/commands'
import { keymap } from '@codemirror/view'
import { isListLine, listRegion, renumberEdits } from '@/helpers/ordered_list'

/**
 * Lists (SPEC §8.2): Tab and Shift+Tab indent, and ordered lists renumber
 * themselves after each edit the user makes (typing, deleting, moving or
 * indenting lines; never on undo, redo or a note being loaded).
 */
const renumbered = Annotation.define<boolean>()
const userEdits = ['input', 'delete', 'move', 'indent']

function changedLines(tr: Transaction): { first: number; last: number } | null {
  let first = Number.POSITIVE_INFINITY
  let last = -1
  tr.changes.iterChangedRanges((_fromA, _toA, fromB, toB) => {
    first = Math.min(first, tr.newDoc.lineAt(fromB).number)
    last = Math.max(last, tr.newDoc.lineAt(toB).number)
  })
  return last < 0 ? null : { first, last }
}

/** Cheap check before scanning the note: is there a list line around the edit? */
function touchesList(tr: Transaction, first: number, last: number): boolean {
  const from = Math.max(first - 1, 1)
  const to = Math.min(last + 1, tr.newDoc.lines)
  return Array.from({ length: to - from + 1 }, (_, offset) => tr.newDoc.line(from + offset).text).some(isListLine)
}

function renumberSpec(tr: Transaction): TransactionSpec | null {
  const range = changedLines(tr)
  if (!range || !touchesList(tr, range.first, range.last)) return null
  const lines = tr.newDoc.toString().split('\n')
  const edits = renumberEdits(lines, listRegion(lines, range.first - 2, range.last))
  if (edits.length === 0) return null
  const changes = edits.map((edit) => {
    const start = tr.newDoc.line(edit.line + 1).from
    return { from: start + edit.from, to: start + edit.to, insert: edit.insert }
  })
  return { changes, sequential: true, annotations: renumbered.of(true) }
}

export const listNumbering = EditorState.transactionFilter.of((tr) => {
  const isUserEdit = userEdits.some((event) => tr.isUserEvent(event))
  if (!tr.docChanged || !isUserEdit || tr.annotation(renumbered)) return tr
  const spec = renumberSpec(tr)
  return spec ? [tr, spec] : tr
})

export function listEditing(): Extension {
  return [
    listNumbering,
    keymap.of([
      { key: 'Tab', run: indentMore, shift: indentLess },
    ]),
  ]
}
