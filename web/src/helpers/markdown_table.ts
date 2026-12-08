/**
 * GitHub tables as data, for the table toolbar (SPEC §8.2): align, move,
 * add and delete rows and columns, then write the table back with aligned
 * pipes. Row 0 is the header; the delimiter line is not a row.
 */
export type ColumnAlign = 'none' | 'left' | 'center' | 'right'

export interface MarkdownTable {
  rows: string[][]
  aligns: ColumnAlign[]
}

export interface TableCell {
  row: number
  column: number
}

const delimiterCell = /^\s*:?-+:?\s*$/

/** Splits a table line on its unescaped pipes, without the outer ones. */
export function splitRow(line: string): string[] {
  const cells = line
    .trim()
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim())
  const inner = line.trim().startsWith('|') ? cells.slice(1) : cells
  return line.trim().endsWith('|') && !line.trim().endsWith('\\|') ? inner.slice(0, -1) : inner
}

export function isDelimiterRow(line: string): boolean {
  const cells = splitRow(line)
  return cells.length > 0 && cells.every((cell) => delimiterCell.test(cell))
}

function alignOf(cell: string): ColumnAlign {
  const left = cell.startsWith(':')
  const right = cell.endsWith(':')
  if (left && right) return 'center'
  if (right) return 'right'
  return left ? 'left' : 'none'
}

function padRow(cells: readonly string[], width: number): string[] {
  return Array.from({ length: width }, (_, index) => cells[index] ?? '')
}

/** Reads a table from its lines, or `null` when the delimiter line is missing. */
export function parseTable(lines: readonly string[]): MarkdownTable | null {
  const [header, delimiter, ...body] = lines
  if (header === undefined || delimiter === undefined || !isDelimiterRow(delimiter)) return null
  const headerCells = splitRow(header)
  const width = headerCells.length
  return {
    rows: [headerCells, ...body.map((line) => padRow(splitRow(line), width))],
    aligns: padRow(splitRow(delimiter), width).map((cell) => alignOf(cell.trim())),
  }
}

const textLength = (text: string) => [...text].length

function padCell(text: string, width: number, align: ColumnAlign): string {
  const gap = width - textLength(text)
  if (align === 'right') return ' '.repeat(gap) + text
  if (align === 'center') return ' '.repeat(Math.floor(gap / 2)) + text + ' '.repeat(Math.ceil(gap / 2))
  return text + ' '.repeat(gap)
}

function delimiterFor(align: ColumnAlign, width: number): string {
  const dashes = '-'.repeat(Math.max(width - (align === 'center' ? 2 : 1), 1))
  const delimiters: Record<ColumnAlign, string> = {
    none: `-${dashes}`,
    left: `:${dashes}`,
    right: `${dashes}:`,
    center: `:${dashes}:`,
  }
  return delimiters[align]
}

/** Writes the table back, every column padded to its widest cell. */
export function formatTable(table: MarkdownTable): string[] {
  const widths = table.aligns.map((_, column) =>
    Math.max(3, ...table.rows.map((row) => textLength(row[column] ?? '')))
  )
  const line = (cells: readonly string[]) => `| ${cells.join(' | ')} |`
  const [header = [], ...body] = table.rows
  const render = (row: readonly string[]) =>
    line(widths.map((width, column) => padCell(row[column] ?? '', width, table.aligns[column] ?? 'none')))
  return [render(header), line(widths.map((width, column) => delimiterFor(table.aligns[column] ?? 'none', width))), ...body.map(render)]
}

/** Cell under a cursor: `lineIndex` within the table, `offset` within the line. */
export function cellAt(lineText: string, lineIndex: number, offset: number): TableCell {
  const before = lineText.slice(0, offset)
  const pipes = (before.match(/(?<!\\)\|/g) ?? []).length
  const column = Math.max(lineText.trim().startsWith('|') ? pipes - 1 : pipes, 0)
  return { row: lineIndex <= 1 ? 0 : lineIndex - 1, column }
}

function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return [...items]
  const copy = [...items]
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item as T)
  return copy
}

export function insertRow(table: MarkdownTable, after: number): MarkdownTable {
  const rows = [...table.rows]
  rows.splice(Math.max(after, 0) + 1, 0, table.aligns.map(() => ''))
  return { ...table, rows }
}

/** Deletes a body row; the header row cannot be deleted. */
export function deleteRow(table: MarkdownTable, row: number): MarkdownTable {
  if (row <= 0 || row >= table.rows.length) return table
  return { ...table, rows: table.rows.filter((_, index) => index !== row) }
}

/** Moves a body row up or down; the header stays in place. */
export function moveRow(table: MarkdownTable, row: number, delta: number): MarkdownTable {
  const target = row + delta
  if (row <= 0 || target <= 0) return table
  return { ...table, rows: moveItem(table.rows, row, target) }
}

export function insertColumn(table: MarkdownTable, after: number): MarkdownTable {
  const at = after + 1
  const insert = <T>(items: readonly T[], value: T) => [...items.slice(0, at), value, ...items.slice(at)]
  return { rows: table.rows.map((row) => insert(row, '')), aligns: insert(table.aligns, 'none') }
}

/** Deletes a column; the last one is kept. */
export function deleteColumn(table: MarkdownTable, column: number): MarkdownTable {
  if (table.aligns.length <= 1) return table
  const keep = <T>(items: readonly T[]) => items.filter((_, index) => index !== column)
  return { rows: table.rows.map(keep), aligns: keep(table.aligns) }
}

export function moveColumn(table: MarkdownTable, column: number, delta: number): MarkdownTable {
  const target = column + delta
  return {
    rows: table.rows.map((row) => moveItem(row, column, target)),
    aligns: moveItem(table.aligns, column, target),
  }
}

export function alignColumn(table: MarkdownTable, column: number, align: ColumnAlign): MarkdownTable {
  return { ...table, aligns: table.aligns.map((current, index) => (index === column ? align : current)) }
}
