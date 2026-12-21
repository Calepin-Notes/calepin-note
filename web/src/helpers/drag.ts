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

/**
 * A note being dragged: its id, the title shown for it and, once read from
 * the local database, its body (the list never holds bodies, SPEC §12).
 */
export interface DraggedNote {
  id: string
  title: string
  body?: string
}

/**
 * What dragged notes drop in another app: a Markdown link to each,
 * `[Title](calepin://note/<id>)`, one per line (SPEC §8.10). The desktop
 * app opens such links; elsewhere they are just text.
 */
export function noteLinksText(notes: readonly DraggedNote[]): string {
  return notes
    .map(({ id, title }) => noteLinkMarkdown(title, { noteId: id, target: { kind: 'note' } }))
    .join('\n')
}

/**
 * What dragged notes drop with Option/Alt held: their Markdown, `# Title`
 * then the body, notes separated by a rule, so that an agent such as Claude
 * Code reads the instructions without access to the app. Null while a body
 * is still unread: the drag then drops the links.
 */
export function noteMarkdownText(notes: readonly DraggedNote[]): string | null {
  if (notes.length === 0 || notes.some((note) => note.body === undefined)) return null
  return notes
    .map(({ title, body = '' }) => [`# ${title}`, body.trim()].filter(Boolean).join('\n\n'))
    .join('\n\n---\n\n')
}

/**
 * The plain text dragged notes drop in another app: their Markdown when
 * `withContent` (Option/Alt held) and every body is read, their links
 * otherwise.
 */
export function noteDragText(notes: readonly DraggedNote[], withContent: boolean): string {
  return (withContent ? noteMarkdownText(notes) : null) ?? noteLinksText(notes)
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
