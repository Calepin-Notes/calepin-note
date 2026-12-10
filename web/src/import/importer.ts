import { classifyImportFile, folderNames, type NoteFileKind, type SkippedFile } from '@/helpers/import_files'
import { importedNote, markdownDraft, type ImportedNote, type NoteDraft } from '@/helpers/import_note'
import { decodeText } from '@/helpers/import_text'
import { readHtmlNote } from './html_note'
import { htmlToMarkdown } from './html_to_markdown'
import { unzipNoteFiles } from './unzip'

/**
 * Import of Markdown and HTML files, folders and ZIP archives (SPEC §8.8),
 * done on the device: files are listed first (`collectSources`), then read
 * and turned into notes one by one (`parseSource`), so a large import never
 * holds every file in memory.
 */
export interface ImportSource {
  path: string
  /** Folders that become notebooks, outermost first. */
  folders: string[]
  kind: NoteFileKind
  /** `File.lastModified`, when known. */
  modified?: number
  read: () => Promise<Uint8Array>
}

export interface CollectedSources {
  sources: ImportSource[]
  skipped: SkippedFile[]
}

/** Path of a picked file: relative to the picked folder when there is one. */
function pickedPath(file: File): { path: string; fromFolder: boolean } {
  const relative = file.webkitRelativePath
  return relative ? { path: relative, fromFolder: true } : { path: file.name, fromFolder: false }
}

async function archiveSources(file: File): Promise<CollectedSources> {
  try {
    const { entries, skipped } = await unzipNoteFiles(new Uint8Array(await file.arrayBuffer()))
    const sources = entries.map((entry) => ({
      path: entry.path,
      folders: folderNames(entry.path),
      kind: entry.kind,
      read: () => Promise.resolve(entry.bytes),
    }))
    return { sources, skipped }
  } catch {
    return { sources: [], skipped: [{ path: file.name, reason: 'unreadable' }] }
  }
}

async function fileSources(file: File): Promise<CollectedSources> {
  const { path, fromFolder } = pickedPath(file)
  const kind = classifyImportFile(path, file.size)
  if (kind === 'ignored' || kind === 'image') return { sources: [], skipped: [] }
  if (kind === 'zip') return archiveSources(file)
  if (kind !== 'markdown' && kind !== 'html') return { sources: [], skipped: [{ path, reason: kind }] }
  const source: ImportSource = {
    path,
    folders: folderNames(path, { stripRoot: fromFolder }),
    kind,
    modified: file.lastModified || undefined,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  }
  return { sources: [source], skipped: [] }
}

/** Lists what the picked files hold, archives opened, in the order given. */
export async function collectSources(files: readonly File[]): Promise<CollectedSources> {
  const collected = await Promise.all(files.map(fileSources))
  return {
    sources: collected.flatMap((item) => item.sources),
    skipped: collected.flatMap((item) => item.skipped),
  }
}

async function htmlDraft(source: ImportSource, text: string): Promise<NoteDraft> {
  const note = readHtmlNote(text)
  return {
    path: source.path,
    folders: source.folders,
    fileModified: source.modified,
    title: note.title ?? undefined,
    body: await htmlToMarkdown(note.root, note.imageMarkers),
    tags: note.tags,
    created: note.created,
    updated: note.updated,
    images: note.imageMarkers.length,
  }
}

/** Reads one file into a note; rejects when the file cannot be read. */
export async function parseSource(source: ImportSource, now: string): Promise<ImportedNote> {
  const text = decodeText(await source.read())
  const draft =
    source.kind === 'html'
      ? await htmlDraft(source, text)
      : markdownDraft({ path: source.path, folders: source.folders, text, fileModified: source.modified })
  return importedNote(draft, now)
}
