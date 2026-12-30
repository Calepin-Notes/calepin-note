/**
 * Paths of imported files (SPEC §8.8): which files are read, which are
 * silently left out, and which folders become notebooks.
 */
export type ImportKind = 'markdown' | 'html' | 'zip' | 'image'

/** A note file, once archives are opened. */
export type NoteFileKind = Extract<ImportKind, 'markdown' | 'html'>

const kindByExtension: Record<string, ImportKind> = {
  md: 'markdown',
  markdown: 'markdown',
  html: 'html',
  htm: 'html',
  zip: 'zip',
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  heic: 'image',
  svg: 'image',
  avif: 'image',
  bmp: 'image',
  ico: 'image',
  tif: 'image',
  tiff: 'image',
}

/** Extensions offered by the file picker. */
export const importAccept = '.md,.markdown,.html,.htm,.zip'

/**
 * Path segments, whatever the separator, without empty ones. Accents are
 * composed: macOS writes file names decomposed, which would not match the
 * same name typed in the app.
 */
export function pathSegments(path: string): string[] {
  return path
    .normalize('NFC')
    .split(/[/\\]+/)
    .filter((segment) => segment !== '')
}

function extensionOf(path: string): string {
  const name = pathSegments(path).at(-1) ?? ''
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

/** Kind of a file by its extension; `null` when the import cannot read it. */
export function importKind(path: string): ImportKind | null {
  const extension = extensionOf(path)
  return Object.hasOwn(kindByExtension, extension) ? (kindByExtension[extension] ?? null) : null
}

const systemFiles = new Set(['thumbs.db', 'desktop.ini'])

/**
 * Files no one chose to import: hidden files and folders (`.DS_Store`,
 * `.git/`…), macOS archive metadata, Windows folder files.
 */
export function isIgnoredPath(path: string): boolean {
  const segments = pathSegments(path)
  const name = segments.at(-1) ?? ''
  return (
    segments.some((segment) => segment.startsWith('.') || segment === '__MACOSX') ||
    systemFiles.has(name.toLowerCase())
  )
}

/**
 * Folders above a file, outermost first: they become nested notebooks.
 * `stripRoot` drops the first one (the folder chosen in a folder picker).
 */
export function folderNames(path: string, options: { stripRoot?: boolean } = {}): string[] {
  const folders = pathSegments(path).slice(0, -1)
  return options.stripRoot ? folders.slice(1) : folders
}

/** File name without its extension. */
export function fileStem(path: string): string {
  const name = pathSegments(path).at(-1) ?? ''
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(0, dot) : name
}

/** Largest file read, in bytes: far above the longest note the app stores. */
export const maxImportFileBytes = 20 * 1024 * 1024

/** Largest archive read, and most bytes inflated from one: it holds many notes. */
export const maxArchiveBytes = 500 * 1024 * 1024

export type SkipReason = 'unsupported' | 'tooLarge' | 'unreadable'

export interface SkippedFile {
  path: string
  reason: SkipReason
}

/** A file read only when needed: the browser's own, or one the desktop app reads (Linux). */
export type ReadableFile = Pick<File, 'size' | 'lastModified' | 'arrayBuffer'>

/** A file dropped on the app, with its path below what was dropped. */
export interface DroppedFile {
  file: ReadableFile
  path: string
  /** Whether the first folder of the path is left out of the notebooks (`folderNames`). */
  stripRoot: boolean
}

/** What an import is given: picked files, or dropped ones with those that could not be read. */
export type ImportInput = File | DroppedFile | SkippedFile

/**
 * What the import does with a file: reads it (its kind), leaves it out
 * silently (`ignored`), or reports why it was skipped. An image is never a
 * note and never skipped: it is read when a note shows it, and reported there.
 */
export function classifyImportFile(path: string, size: number): ImportKind | 'ignored' | SkipReason {
  if (isIgnoredPath(path)) return 'ignored'
  const kind = importKind(path)
  if (kind === null) return 'unsupported'
  if (kind === 'image') return 'image'
  const limit = kind === 'zip' ? maxArchiveBytes : maxImportFileBytes
  return size > limit ? 'tooLarge' : kind
}

/** Whether the browser can pick a whole folder (`<input webkitdirectory>`). */
export function supportsFolderPicker(input: object = HTMLInputElement.prototype): boolean {
  return 'webkitdirectory' in input
}
