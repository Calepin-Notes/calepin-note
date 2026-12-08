import {
  exportLayout,
  noteFrontMatter,
  noteMarkdown,
  type ExportFile,
  type ExportLibrary,
} from '@calepin/shared'
import { baseName, exportExtensions, type ExportFormat } from '@/helpers/export_files'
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
}

export interface ExportedFile {
  fileName: string
  content: string
}

/** `.md` file: YAML front matter then the body as stored. */
export function markdownFile(file: ExportFile): string {
  return noteMarkdown(
    noteFrontMatter(file.note, { notebook: file.notebook, tags: file.tags }),
    file.note.body
  )
}

async function fileContent(file: ExportFile, request: ArchiveRequest): Promise<string> {
  return request.format === 'markdown' ? markdownFile(file) : request.renderHtml(file)
}

/**
 * Contents of every file. Markdown is built in one synchronous pass; HTML
 * files are rendered one after the other (Shiki and Mermaid load on demand
 * and queue their work).
 */
async function zipEntries(files: readonly ExportFile[], request: ArchiveRequest): Promise<ZipFile[]> {
  const entry = (file: ExportFile, content: string): ZipFile => ({
    path: file.path,
    content,
    mtime: file.note.updated_at,
  })
  if (request.format === 'markdown') return files.map((file) => entry(file, markdownFile(file)))
  const entries: ZipFile[] = []
  for (const file of files) entries.push(entry(file, await fileContent(file, request)))
  return entries
}

/** ZIP of the library, or of one notebook's subtree. */
export async function buildArchive(library: ExportLibrary, request: ArchiveRequest): Promise<Uint8Array> {
  const layout = exportLayout(library, {
    extension: exportExtensions[request.format],
    rootNotebookId: request.rootNotebookId ?? null,
  })
  return zipFiles(await zipEntries(layout.files, request), layout.folders)
}

/**
 * One note as a single file, or `null` when the note is gone or in the
 * trash. `library` needs that note, the notebooks and its tags.
 */
export async function buildNoteFile(
  library: ExportLibrary,
  noteId: string,
  request: Omit<ArchiveRequest, 'rootNotebookId'>
): Promise<ExportedFile | null> {
  const notes = library.notes.filter((note) => note.id === noteId)
  const [file] = exportLayout({ ...library, notes }, { extension: exportExtensions[request.format] }).files
  if (!file) return null
  return { fileName: baseName(file.path), content: await fileContent(file, request) }
}
