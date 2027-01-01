import {
  commonKind,
  conversionEdits,
  withLineEdits,
  type ItemLines,
  type ListKind,
  type ListTarget,
} from '@/helpers/list_conversion'
import { outerLists } from './list_rules'
import { markdownParser } from './renderer'

/** A list with the lists nested in it; lines are 0-based, `end` excluded. */
export interface NoteList extends ItemLines {
  /** Items of every level, in order, one per line at most. */
  items: ItemLines[]
}

/**
 * Lists of a note body, read by the preview's own Markdown parser: code that
 * looks like a list is none, and lists next to each other stay apart.
 */
export function noteLists(body: string): NoteList[] {
  const lines = body.split('\n')
  const trimmed = ([start, end]: [number, number]): ItemLines => {
    let last = end
    while (last > start + 1 && /^[\s>]*$/.test(lines[last - 1] ?? '')) last -= 1
    return { start, end: last }
  }
  return outerLists(markdownParser().parse(body, {})).flatMap(({ open, inside }) => {
    if (!open.map) return []
    const items = new Map<number, ItemLines>()
    for (const [index, { type, map }] of inside.entries()) {
      if (type !== 'list_item_open' || !map || items.has(map[0])) continue
      const first = inside[index + 1]?.type ?? ''
      const startsWithBlock = !['paragraph_open', 'list_item_close'].includes(first)
      items.set(map[0], { ...trimmed(map), startsWithBlock })
    }
    return [{ ...trimmed(open.map), items: [...items.values()] }]
  })
}

/** The outermost list a line (0-based) is in. */
export function listAt(body: string, line: number): NoteList | null {
  return noteLists(body).find((list) => line >= list.start && line < list.end) ?? null
}

/** Kind of the list on a line, `null` when its items differ. */
export function listKindAt(body: string, line: number): ListKind | null {
  const list = listAt(body, line)
  return list && commonKind(body.split('\n'), list.items)
}

/** `body` with the whole list on a line (0-based) turned into `target`. */
export function convertListAt(body: string, line: number, target: ListTarget): string {
  const list = listAt(body, line)
  if (!list) return body
  const lines = body.split('\n')
  return withLineEdits(lines, conversionEdits(lines, list.items, target, { paragraphs: true }))
}
