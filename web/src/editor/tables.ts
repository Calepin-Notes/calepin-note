import { syntaxTree } from '@codemirror/language'
import type { EditorState, StateCommand } from '@codemirror/state'
import {
  alignColumn,
  cellAt,
  deleteColumn,
  deleteRow,
  formatTable,
  insertColumn,
  insertRow,
  moveColumn,
  moveRow,
  parseTable,
  type ColumnAlign,
  type MarkdownTable,
  type TableCell,
} from '@/helpers/markdown_table'

/**
 * Table toolbar commands (SPEC §8.2): the table under the cursor is read,
 * changed, then written back with aligned columns, the cursor staying in
 * the same cell.
 */
export interface TableContext {
  from: number
  to: number
  table: MarkdownTable
  cell: TableCell
}

export function tableAt(state: EditorState): TableContext | null {
  const head = state.selection.main.head
  let node = syntaxTree(state).resolveInner(head, -1)
  while (node.name !== 'Table' && node.parent) node = node.parent
  if (node.name !== 'Table') return null
  const from = state.doc.lineAt(node.from).from
  const to = state.doc.lineAt(node.to).to
  const table = parseTable(state.sliceDoc(from, to).split('\n'))
  if (!table) return null
  const line = state.doc.lineAt(head)
  const lineIndex = line.number - state.doc.lineAt(from).number
  return { from, to, table, cell: cellAt(line.text, lineIndex, head - line.from) }
}

/** Offset of a cell's text start within the formatted table. */
function cellOffset(lines: readonly string[], cell: TableCell): number {
  const lineIndex = cell.row === 0 ? 0 : cell.row + 1
  const before = lines.slice(0, lineIndex).reduce((total, line) => total + line.length + 1, 0)
  const line = lines[lineIndex] ?? ''
  const pipe = [...line.matchAll(/(?<!\\)\|/g)][cell.column]?.index ?? 0
  return before + pipe + 2
}

export type TableOperation = (table: MarkdownTable, cell: TableCell) => { table: MarkdownTable; cell: TableCell }

function tableCommand(operation: TableOperation): StateCommand {
  return ({ state, dispatch }) => {
    const context = tableAt(state)
    if (!context) return false
    const result = operation(context.table, context.cell)
    const lines = formatTable(result.table)
    const lastRow = result.table.rows.length - 1
    const lastColumn = result.table.aligns.length - 1
    const cell = { row: Math.min(result.cell.row, lastRow), column: Math.min(Math.max(result.cell.column, 0), lastColumn) }
    const insert = lines.join('\n')
    dispatch(
      state.update({
        changes: { from: context.from, to: context.to, insert },
        selection: { anchor: context.from + cellOffset(lines, cell) },
        userEvent: 'input.table',
      })
    )
    return true
  }
}

export const tableCommands = {
  format: tableCommand((table, cell) => ({ table, cell })),
  align: (align: ColumnAlign) => tableCommand((table, cell) => ({ table: alignColumn(table, cell.column, align), cell })),
  insertRowAfter: tableCommand((table, cell) => ({ table: insertRow(table, cell.row), cell: { ...cell, row: cell.row + 1 } })),
  deleteRow: tableCommand((table, cell) => ({ table: deleteRow(table, cell.row), cell: { ...cell, row: Math.max(cell.row - 1, 0) } })),
  moveRowUp: tableCommand((table, cell) => ({ table: moveRow(table, cell.row, -1), cell: { ...cell, row: cell.row > 1 ? cell.row - 1 : cell.row } })),
  moveRowDown: tableCommand((table, cell) => {
    const canMove = cell.row > 0 && cell.row < table.rows.length - 1
    return { table: moveRow(table, cell.row, 1), cell: { ...cell, row: canMove ? cell.row + 1 : cell.row } }
  }),
  insertColumnAfter: tableCommand((table, cell) => ({ table: insertColumn(table, cell.column), cell: { ...cell, column: cell.column + 1 } })),
  deleteColumn: tableCommand((table, cell) => ({ table: deleteColumn(table, cell.column), cell: { ...cell, column: cell.column - 1 } })),
  moveColumnLeft: tableCommand((table, cell) => ({ table: moveColumn(table, cell.column, -1), cell: { ...cell, column: Math.max(cell.column - 1, 0) } })),
  moveColumnRight: tableCommand((table, cell) => ({ table: moveColumn(table, cell.column, 1), cell: { ...cell, column: cell.column + 1 } })),
}

export type TableCommandName = Exclude<keyof typeof tableCommands, 'align'>
