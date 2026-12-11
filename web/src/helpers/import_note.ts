import { entityFieldLimits, parseFrontMatter, type NoteStatus } from '@calepin/shared'
import { importDates } from './import_dates'
import { fileStem } from './import_files'
import { leadingHeading, stripLocalImages, stripNul } from './import_text'

/**
 * A note read from an imported file (SPEC §8.8), ready to be written: where
 * it goes, what it says and when it was written.
 */
export interface ImportedNote {
  /** Path of the file, for the report. */
  path: string
  /** Notebook path under the import target, outermost first. */
  notebook: string[]
  title: string
  body: string
  tags: string[]
  status: NoteStatus
  pinned: boolean
  created_at: string
  updated_at: string
  /** Local images of the body, each replaced by a marker until it is attached. */
  images: number
  /** `data:` URIs of the inline ones, in the order of their `inline` markers. */
  inlineImages: string[]
  /** Whether the body is longer than a note can hold (it will be cut). */
  truncated: boolean
}

/** What a file says, before defaults: only `body` is always known. */
export interface NoteDraft {
  path: string
  /** Folders above the file, used when the file names no notebook. */
  folders: readonly string[]
  body: string
  title?: string
  notebook?: readonly string[]
  tags?: readonly string[]
  status?: NoteStatus
  pinned?: boolean
  created?: string
  updated?: string
  fileModified?: number
  images?: number
  inlineImages?: readonly string[]
}

/** A title on one line, without NUL characters. */
function cleanTitle(title: string): string {
  return stripNul(title).replace(/\s+/g, ' ').trim()
}

/** The note of a draft: defaults applied, dates settled at `now`. */
export function importedNote(draft: NoteDraft, now: string): ImportedNote {
  const body = stripNul(draft.body)
  return {
    path: draft.path,
    notebook: [...(draft.notebook ?? draft.folders)].map(cleanTitle),
    title: cleanTitle(draft.title ?? '') || cleanTitle(fileStem(draft.path)),
    body,
    tags: [...(draft.tags ?? [])].map(stripNul),
    status: draft.status ?? 'none',
    pinned: draft.pinned ?? false,
    ...importDates({ created: draft.created, updated: draft.updated, fileModified: draft.fileModified, now }),
    images: draft.images ?? 0,
    inlineImages: [...(draft.inlineImages ?? [])],
    truncated: body.length > entityFieldLimits.body,
  }
}

export interface MarkdownFile {
  path: string
  folders: readonly string[]
  text: string
  fileModified?: number
}

/**
 * Draft of a Markdown file. Front matter wins (ours reads back as exported);
 * without a title there, a leading `# heading` becomes the title and leaves
 * the body, else the file name is the title. Local images become markers.
 */
export function markdownDraft(file: MarkdownFile): NoteDraft {
  const { fields, body } = parseFrontMatter(file.text)
  const heading = fields.title === undefined ? leadingHeading(body) : null
  const stripped = stripLocalImages(heading ? heading.rest : body)
  return {
    path: file.path,
    folders: file.folders,
    fileModified: file.fileModified,
    body: stripped.body,
    images: stripped.images,
    inlineImages: stripped.inline,
    title: fields.title ?? heading?.title,
    notebook: fields.notebook,
    tags: fields.tags,
    status: fields.status,
    pinned: fields.pinned,
    created: fields.created_at,
    updated: fields.updated_at,
  }
}
