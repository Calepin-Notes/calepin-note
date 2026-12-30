import {
  classifyImportFile,
  folderNames,
  type DroppedFile,
  type ImportInput,
  type NoteFileKind,
  type ReadableFile,
  type SkippedFile,
} from '@/helpers/import_files'
import { buildImageIndex, namedImageFile, type ImageIndex, type IndexedImage } from '@/helpers/import_images'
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
  /** Image files picked with this one (same folder pick, same archive), by key. */
  images: ImageIndex
}

export interface CollectedSources {
  sources: ImportSource[]
  skipped: SkippedFile[]
}

/** What one picked file holds; `images` are those its sources do not index yet. */
interface PickedFile {
  sources: (Omit<ImportSource, 'images'> & { images?: ImageIndex })[]
  skipped: SkippedFile[]
  images: IndexedImage[]
}

/** Path of a picked file: relative to the picked folder when there is one. */
function pickedFile(file: File): DroppedFile {
  const relative = file.webkitRelativePath
  return { file, path: relative || file.name, stripRoot: relative !== '' }
}

/** Notes of an archive find their images in the archive, by their paths in it. */
async function archiveSources(file: ReadableFile, path: string): Promise<PickedFile> {
  try {
    const unzipped = await unzipNoteFiles(new Uint8Array(await file.arrayBuffer()))
    const images = buildImageIndex(unzipped.images)
    const sources = unzipped.entries.map((entry) => ({
      path: entry.path,
      folders: folderNames(entry.path),
      kind: entry.kind,
      read: entry.read,
      images,
    }))
    return { sources, skipped: unzipped.skipped, images: [] }
  } catch {
    return { sources: [], skipped: [{ path, reason: 'unreadable' }], images: [] }
  }
}

/** The file itself when it is the browser's, else its bytes. */
async function contentOf(file: ReadableFile): Promise<Blob | Uint8Array<ArrayBuffer>> {
  return file instanceof Blob ? file : new Uint8Array(await file.arrayBuffer())
}

async function fileSources(input: ImportInput): Promise<PickedFile> {
  if ('reason' in input) return { sources: [], skipped: [input], images: [] }
  const { file, path, stripRoot } = input instanceof File ? pickedFile(input) : input
  const kind = classifyImportFile(path, file.size)
  if (kind === 'ignored') return { sources: [], skipped: [], images: [] }
  if (kind === 'image') {
    const image = { path, size: file.size, file: async () => namedImageFile(await contentOf(file), path) }
    return { sources: [], skipped: [], images: [image] }
  }
  if (kind === 'zip') return archiveSources(file, path)
  if (kind !== 'markdown' && kind !== 'html') {
    return { sources: [], skipped: [{ path, reason: kind }], images: [] }
  }
  const source = {
    path,
    folders: folderNames(path, { stripRoot }),
    kind,
    modified: file.lastModified || undefined,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  }
  return { sources: [source], skipped: [], images: [] }
}

/**
 * Lists what the picked or dropped files hold, archives opened, in the order given.
 * Image files are not sources: each note file knows those picked with it.
 */
export async function collectSources(files: readonly ImportInput[]): Promise<CollectedSources> {
  const collected = await Promise.all(files.map(fileSources))
  const picked = buildImageIndex(collected.flatMap((item) => item.images))
  return {
    sources: collected.flatMap((item) =>
      item.sources.map((source) => ({ ...source, images: source.images ?? picked }))
    ),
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
    inlineImages: note.inlineImages,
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
