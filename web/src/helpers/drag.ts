import { brand } from '@calepin/shared/brand'
import { noteLinkMarkdown } from './note_links'

/** dataTransfer types of in-app drags (custom so other apps ignore them). */
export const dragTypes = {
  notes: `application/x-${brand.slug}-notes`,
  notebook: `application/x-${brand.slug}-notebook`,
} as const

export type DragKind = keyof typeof dragTypes

/**
 * Type of what a drag drops in other apps (a terminal, an editor): plain
 * text. `text/uri-list` is left out on purpose: a terminal given a URL
 * would paste the bare URL instead of the Markdown link.
 */
export const externalDragType = 'text/plain'

/** A note being dragged: its id and the title shown for it. */
export interface DraggedNote {
  id: string
  title: string
}

/**
 * What dragged notes drop in another app: a Markdown link to each,
 * `[Title](calepin://note/<id>)`, one per line (SPEC §8.10). The desktop
 * app opens such links; elsewhere they are just text.
 */
export function noteLinksText(notes: readonly DraggedNote[]): string {
  return notes.map(({ id, title }) => noteLinkMarkdown(title, { noteId: id, target: { kind: 'note' } })).join('\n')
}

/**
 * What a dragged notebook drops in another app (SPEC §8.10): its name and
 * id as plain text, `Name (notebook <id>)`, `label` being the word for a
 * notebook in the UI language. No `calepin://` link: the app opens notes
 * only.
 */
export function notebookDragText(name: string, id: string, label: string): string {
  return `${name.trim()} (${label} ${id})`
}

export function encodeDraggedIds(ids: readonly string[]): string {
  return JSON.stringify(ids)
}

/**
 * Ids carried by a drag; anything malformed yields an empty list.
 */
export function decodeDraggedIds(data: string): string[] {
  try {
    const value: unknown = JSON.parse(data)
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/**
 * Kind of an in-app drag from its dataTransfer types, if any.
 */
export function dragKindOf(types: readonly string[]): DragKind | null {
  if (types.includes(dragTypes.notebook)) return 'notebook'
  if (types.includes(dragTypes.notes)) return 'notes'
  return null
}
