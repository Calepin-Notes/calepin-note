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
import { zipFiles, type ZipFile } from './zip'

/**
 * Builds export files from a snapshot of the local database (SPEC §7,
 * §8.8). Markdown is computed here; HTML goes through `renderHtml` (the
 * preview pipeline, which needs translated labels and the DOM).
 */
export type HtmlRenderer = (file: ExportFile) => Promise<string>

export interface ArchiveRequest {
  format: ExportFormat
  /** Only this notebook and its sub-notebooks; the whole library when absent. */
  rootNotebookId?: string | null
  renderHtml: HtmlRenderer
  /** Files of these attachments; an id missing from the answer has no file at hand. */
  readAttachments: (ids: readonly string[]) => Promise<ReadonlyMap<string, ArchivedAttachment>>
}

export interface Archive {
  data: Uint8Array
  /** Images shown by the notes whose file could not be added. */
  missingImages: number
}

export interface ExportedFile {
  fileName: string
  content: string
}

async function fileContent(
  file: ExportFile,
  request: Pick<ArchiveRequest, 'format' | 'renderHtml'>
): Promise<string> {
  return request.format === 'markdown' ? exportFileMarkdown(file) : request.renderHtml(file)
}

function noteEntry(file: ExportFile, content: string): ZipFile {
  return { path: file.path, content, mtime: file.note.updated_at }
}

interface ArchiveContent {
  entries: ZipFile[]
  missingImages: number
}

/**
 * Notes in Markdown, then the images they show under `attachments/`, each
 * link turned into a relative path. An image without a file keeps its
 * `attachment:<id>` link.
 */
async function markdownContent(
  files: readonly ExportFile[],
  request: ArchiveRequest
): Promise<ArchiveContent> {
  const ids = [...new Set(files.flatMap((file) => attachmentIds(file.note.body)))]
  const images = ids.length > 0 ? await request.readAttachments(ids) : new Map<string, ArchivedAttachment>()
  const paths = new Map(
    [...images].map(([id, { filename }]) => [id, archiveAttachmentPath({ id, filename })] as const)
  )
  const notes = files.map((file) => {
    const body = withArchivedAttachments(file.note.body, file.path, paths)
    return noteEntry(file, exportFileMarkdown({ ...file, note: { ...file.note, body } }))
  })
  const attachments = [...images].map(([id, { bytes }]) => ({ path: paths.get(id) ?? id, content: bytes }))
  return { entries: [...notes, ...attachments], missingImages: ids.length - images.size }
}

/**
 * Notes in HTML, their images embedded by the renderer. Rendered one after
 * the other (Shiki and Mermaid load on demand and queue their work).
 */
async function htmlContent(files: readonly ExportFile[], request: ArchiveRequest): Promise<ArchiveContent> {
  const entries: ZipFile[] = []
  for (const file of files) entries.push(noteEntry(file, await request.renderHtml(file)))
  return { entries, missingImages: 0 }
}

/** ZIP of the library, or of one notebook's subtree. */
export async function buildArchive(library: ExportLibrary, request: ArchiveRequest): Promise<Archive> {
  const { files, folders } = exportLayout(library, {
    extension: exportExtensions[request.format],
    rootNotebookId: request.rootNotebookId ?? null,
  })
  const content = request.format === 'markdown' ? markdownContent : htmlContent
  const { entries, missingImages } = await content(files, request)
  return { data: await zipFiles(entries, folders), missingImages }
}

/**
 * One note as a single file, or `null` when the note is gone or in the
 * trash. `library` needs that note, the notebooks and its tags.
 */
export async function buildNoteFile(
  library: ExportLibrary,
  noteId: string,
  request: Pick<ArchiveRequest, 'format' | 'renderHtml'>
): Promise<ExportedFile | null> {
  const notes = library.notes.filter((note) => note.id === noteId)
  const [file] = exportLayout({ ...library, notes }, { extension: exportExtensions[request.format] }).files
  if (!file) return null
  return { fileName: baseName(file.path), content: await fileContent(file, request) }
}
