import {
  archiveAttachmentPath,
  exportFileMarkdown,
  exportLayout,
  type ExportFile,
  type ExportLibrary,
} from '@calepin/shared'
import { attachmentIds, withArchivedAttachments } from '@/helpers/export_attachments'
import { baseName, exportExtensions, type ExportFormat } from '@/helpers/export_files'
import type { ArchivedAttachment } from './attachment_files'
import type { ZipFile } from './zip'

/**
 * Lays export files out from a snapshot of the local database (SPEC §7,
 * §8.8). Markdown needs neither the DOM nor the stores: it is computed in
 * the archive worker (`archive_jobs.ts`). HTML goes through `renderHtml`
 * (the preview pipeline, which needs translated labels and the DOM).
 */
export type HtmlRenderer = (file: ExportFile) => Promise<string>

/** Files of these attachments; an id missing from the answer has no file at hand. */
export type AttachmentReader = (ids: readonly string[]) => Promise<ReadonlyMap<string, ArchivedAttachment>>

/** What goes into an archive, before it is zipped. */
export interface ArchiveContent {
  files: ZipFile[]
  folders: string[]
  /** Images shown by the notes whose file could not be added. */
  missingImages: number
}

export interface ExportedFile {
  fileName: string
  content: string
}

/** `rootNotebookId`: only this notebook and its sub-notebooks; `null`, the whole library. */
function layoutOf(library: ExportLibrary, format: ExportFormat, rootNotebookId: string | null) {
  return exportLayout(library, { extension: exportExtensions[format], rootNotebookId })
}

function noteEntry(file: ExportFile, content: string): ZipFile {
  return { path: file.path, content, mtime: file.note.updated_at }
}

/**
 * Notes in Markdown, then the images they show under `attachments/`, each
 * link turned into a relative path. An image without a file keeps its
 * `attachment:<id>` link.
 */
export async function markdownContent(
  library: ExportLibrary,
  rootNotebookId: string | null,
  readAttachments: AttachmentReader
): Promise<ArchiveContent> {
  const { files, folders } = layoutOf(library, 'markdown', rootNotebookId)
  const ids = [...new Set(files.flatMap((file) => attachmentIds(file.note.body)))]
  const images = ids.length > 0 ? await readAttachments(ids) : new Map<string, ArchivedAttachment>()
  const paths = new Map(
    [...images].map(([id, { filename }]) => [id, archiveAttachmentPath({ id, filename })] as const)
  )
  const notes = files.map((file) => {
    const body = withArchivedAttachments(file.note.body, file.path, paths)
    return noteEntry(file, exportFileMarkdown({ ...file, note: { ...file.note, body } }))
  })
  const attachments = [...images].map(([id, { bytes }]) => ({ path: paths.get(id) ?? id, content: bytes }))
  return { files: [...notes, ...attachments], folders, missingImages: ids.length - images.size }
}

export interface HtmlContentOptions {
  rootNotebookId: string | null
  renderHtml: HtmlRenderer
  /** Called before each note, with the number of notes done. */
  onProgress?: (done: number, total: number) => void
  /** Awaited before each note: lets the browser breathe (`createPacer`). */
  pace?: () => Promise<void>
}

/**
 * Notes in HTML, their images embedded by the renderer. Rendered one after
 * the other (Shiki and Mermaid load on demand and queue their work).
 */
export async function htmlContent(
  library: ExportLibrary,
  { rootNotebookId, renderHtml, onProgress, pace }: HtmlContentOptions
): Promise<ArchiveContent> {
  const { files, folders } = layoutOf(library, 'html', rootNotebookId)
  const entries: ZipFile[] = []
  for (const [done, file] of files.entries()) {
    onProgress?.(done, files.length)
    await pace?.()
    entries.push(noteEntry(file, await renderHtml(file)))
  }
  return { files: entries, folders, missingImages: 0 }
}

/**
 * One note as a single file, or `null` when the note is gone or in the
 * trash. `library` needs that note, the notebooks and its tags.
 */
export async function buildNoteFile(
  library: ExportLibrary,
  noteId: string,
  { format, renderHtml }: { format: ExportFormat; renderHtml: HtmlRenderer }
): Promise<ExportedFile | null> {
  const notes = library.notes.filter((note) => note.id === noteId)
  const [file] = layoutOf({ ...library, notes }, format, null).files
  if (!file) return null
  const content = format === 'markdown' ? exportFileMarkdown(file) : await renderHtml(file)
  return { fileName: baseName(file.path), content }
}
