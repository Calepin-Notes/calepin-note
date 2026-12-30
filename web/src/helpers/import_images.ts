import type { ImageRejection } from './image_processing'
import { maxImportFileBytes, pathSegments } from './import_files'
import { codeSegments, inlineImageName, readImageMarker, type ImageMarker } from './import_text'

/**
 * Images of imported notes (SPEC §8.8): which file a marker names, among
 * the files picked with the notes, and how markers give way to attachment
 * references. Pure: reading and storing the files is the caller's work.
 */

/**
 * Why an image stayed a marker: refused like a pasted image would be,
 * `missing` from the picked files, over the account's storage (`quota`), or
 * (when re-attaching) belonging to a note that is not in the app any more.
 */
export type ImageFailureReason = ImageRejection | 'storage' | 'quota' | 'missing' | 'note_missing'

export interface ImageFailure {
  /** Path of the note file showing the image. */
  note: string
  /** The image as the note names it. */
  name: string
  reason: ImageFailureReason
}

const mimeByExtension: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  heic: 'image/heic',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  tif: 'image/tiff',
  tiff: 'image/tiff',
}

/** MIME type of an image file by its extension; empty when unknown. */
export function imageMimeType(path: string): string {
  const extension = /\.([^./\\]+)$/.exec(path)?.[1]?.toLowerCase() ?? ''
  return Object.hasOwn(mimeByExtension, extension) ? (mimeByExtension[extension] ?? '') : ''
}

/**
 * An image file under its own name, with a type the attachments can judge:
 * the one the browser gave, else the one of the extension (files of an
 * archive have none).
 */
export function namedImageFile(content: Blob | Uint8Array<ArrayBuffer>, path: string): File {
  const declared = content instanceof Blob ? content.type : ''
  const type = declared.startsWith('image/') ? declared : imageMimeType(path)
  return new File([content], pathSegments(path).at(-1) ?? 'image', { type })
}

/** An image file picked with the notes, read only when a note shows it. */
export interface IndexedImage {
  path: string
  /** Size in bytes, known without reading the file. */
  size: number
  /** Set when the file is known to be too large to be read (archive budget). */
  tooLarge?: boolean
  file: () => Promise<File>
}

export type ImageIndex = ReadonlyMap<string, IndexedImage>

/**
 * Key of an image path in the index: composed accents, `/` separators, no
 * case (macOS and Windows have none), and runs of `-` folded like
 * `imageMarker` folds them, so that the name kept in a marker finds its file.
 */
export function imageKey(path: string): string {
  return pathSegments(path).join('/').toLowerCase().replace(/-{2,}/g, '-')
}

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const attachmentName = new RegExp(`^attachment:(${uuid})$`, 'i')
/** Where the archives of the app keep a file: `attachments/<id>/<name>`. */
const archivedPath = new RegExp(`(?:^|/)attachments/(${uuid})/[^/]+$`, 'i')

/** Id of the attachment a note of the app names by its `attachment:<id>` reference, or null. */
export function referencedAttachmentId(name: string): string | null {
  return attachmentName.exec(name.trim())?.[1]?.toLowerCase() ?? null
}

/** Key of an attachment of the app, whatever the name of its file; none for another image. */
function attachmentKeys(path: string): string[] {
  const id = referencedAttachmentId(path) ?? archivedPath.exec(path)?.[1]?.toLowerCase()
  return id === undefined ? [] : [`attachment:${id}`]
}

/**
 * Images by key, those of an archive of the app also by attachment id; of
 * two files with one key, the first is kept.
 */
export function buildImageIndex(images: readonly IndexedImage[]): ImageIndex {
  return new Map(
    images
      .toReversed()
      .flatMap((image) => [imageKey(image.path), ...attachmentKeys(image.path)].map((key) => [key, image]))
  )
}

/** Path without its `.` and `..` segments; null when it leaves the picked files. */
function normalizedPath(segments: readonly string[]): string[] | null {
  return segments.reduce<string[] | null>((path, segment) => {
    if (path === null || segment === '.') return path
    if (segment !== '..') return [...path, segment]
    return path.length > 0 ? path.slice(0, -1) : null
  }, [])
}

/**
 * Folders an image path may start from, likeliest first. Always the note's
 * folder; those above it, up to the picked root, only for a path that says
 * so: rooted (`/a.png`), or through a folder (`assets/a.png`), as some apps
 * name images from the root of the vault. A bare name (`photo.png`) or an
 * explicit `./` or `../` means one place only: a file of the same name
 * further up is another image.
 */
function startingFolders(folders: readonly string[], name: string): (readonly string[])[] {
  const path = name.replaceAll('\\', '/')
  const mayStartAbove = path.includes('/') && !/^\.\.?\//.test(path)
  if (!mayStartAbove) return [folders]
  return Array.from({ length: folders.length + 1 }, (_unused, index) =>
    folders.slice(0, folders.length - index)
  )
}

/**
 * Keys an image named `name` by a note of `folders` may have, likeliest
 * first (see `startingFolders`); with, then without, a `?query` or `#hash`;
 * then by attachment id, for the references and archives of the app.
 */
export function imageCandidates(folders: readonly string[], name: string): string[] {
  const names = [name, name.replace(/[?#].*$/, '')].filter((candidate) => candidate.trim() !== '')
  const keys = names.flatMap((candidate) =>
    startingFolders(folders, candidate)
      .map((folder) => normalizedPath([...folder, ...pathSegments(candidate)]))
      .filter((path) => path !== null && path.length > 0)
      .map((path) => imageKey((path ?? []).join('/')))
  )
  return [...new Set([...keys, ...names.flatMap(attachmentKeys)])]
}

/** The picked image a note of `folders` names `name`, or null. */
export function findImage(index: ImageIndex, folders: readonly string[], name: string): IndexedImage | null {
  const key = imageCandidates(folders, name).find((candidate) => index.has(candidate))
  return key === undefined ? null : (index.get(key) ?? null)
}

const dataUriHead = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)?((?:;[^;,]*)*),/i

function base64Bytes(payload: string): Uint8Array<ArrayBuffer> | null {
  try {
    return Uint8Array.from(atob(payload.replace(/\s+/g, '')), (character) => character.charCodeAt(0))
  } catch {
    return null
  }
}

function percentBytes(payload: string): Uint8Array<ArrayBuffer> | null {
  try {
    return new TextEncoder().encode(decodeURIComponent(payload))
  } catch {
    return null
  }
}

/**
 * The file a `data:` URI carries (base64 or percent-encoded), named
 * `image.<extension>`; null when the URI cannot be read. Its type is the
 * declared one: what is not an image is refused when it is attached.
 */
export function dataUriFile(uri: string): File | null {
  const trimmed = uri.trim().replace(/^<|>$/g, '').trim()
  const head = dataUriHead.exec(trimmed)
  if (!head) return null
  const type = (head[1] ?? '').toLowerCase()
  const payload = trimmed.slice(head[0].length)
  const bytes = /;base64$/i.test(head[2] ?? '') ? base64Bytes(payload) : percentBytes(payload)
  if (!bytes) return null
  const extension = Object.entries(mimeByExtension).find(([, mime]) => mime === type)?.[0] ?? 'bin'
  return new File([bytes], `image.${extension}`, { type })
}

/** Names never hold `<` or `>` (see `imageMarker`): each attempt stops at the next one, in linear time. */
const imageMarkerPattern = /<!-- image: ([^<>\n]*?) -->/g

/**
 * Body where each image marker is what `replace` gives for it (`null`: the
 * marker stays). Markers written in code are not markers. `index` counts
 * the markers of the body, in order.
 */
export function mapImageMarkers(
  body: string,
  replace: (name: string, index: number, alt: string) => string | null
): string {
  let index = 0
  // A counter carried through the replacements: the callbacks run in the order of the text.
  const replaceIn = (text: string) =>
    text.replace(imageMarkerPattern, (marker, content: string) => {
      const { name, alt } = readImageMarker(content)
      return replace(name, index++, alt) ?? marker
    })
  return codeSegments(body)
    .map((segment) => (segment.code ? segment.text : replaceIn(segment.text)))
    .join('')
}

/** Image markers of a body, in order. */
export function imageMarkers(body: string): ImageMarker[] {
  const markers: ImageMarker[] = []
  mapImageMarkers(body, (name, _index, alt) => {
    markers.push({ name, alt })
    return null
  })
  return markers
}

/** Names of the image markers of a body, in order. */
export function imageMarkerNames(body: string): string[] {
  return imageMarkers(body).map((marker) => marker.name)
}

/** What a marker stands for: a picked file, a `data:` URI, or the reason there is none. */
export type MarkerTarget =
  | { name: string; image: IndexedImage }
  | { name: string; uri: string }
  | { name: string; reason: ImageFailureReason }

export interface MarkerContext {
  /** Folders of the note file among the picked files, outermost first. */
  folders: readonly string[]
  /** `data:` URIs of the note file, in the order of its `inline` markers. */
  inline: readonly string[]
  index: ImageIndex
}

function fileTarget(name: string, context: MarkerContext): MarkerTarget {
  const image = findImage(context.index, context.folders, name)
  if (!image) return { name, reason: 'missing' }
  const tooLarge = image.tooLarge === true || image.size > maxImportFileBytes
  return tooLarge ? { name, reason: 'too_large' } : { name, image }
}

/**
 * What each marker of a note stands for. Inline images have no name: the
 * n-th `inline` marker is the n-th `data:` URI of the file, and only when
 * both counts agree (a body edited or cut since leaves them as they are).
 */
export function markerTargets(names: readonly string[], context: MarkerContext): MarkerTarget[] {
  const inlineCount = names.filter((name) => name === inlineImageName).length
  const uris = inlineCount === context.inline.length ? [...context.inline] : []
  return names.map((name) => {
    if (name !== inlineImageName) return fileTarget(name, context)
    const uri = uris.shift()
    return uri === undefined ? { name, reason: 'missing' } : { name, uri }
  })
}

/** A marker to replace: by `reference`, or kept when there is none. */
export interface MarkerSlot {
  name: string
  reference: string | null
}

export interface ReplacedMarkers {
  body: string
  /** Positions in `slots` of the references written. */
  used: number[]
}

/**
 * Body with its markers replaced by the references of `slots`, matched by
 * name and in order: the n-th marker of a name takes the n-th slot of that
 * name. A marker without a slot, or whose slot has no reference, stays.
 */
export function replaceImageMarkers(body: string, slots: readonly MarkerSlot[]): ReplacedMarkers {
  const queues = Map.groupBy(
    slots.map((slot, position) => ({ ...slot, position })),
    (slot) => slot.name
  )
  const used: number[] = []
  const replaced = mapImageMarkers(body, (name) => {
    const slot = queues.get(name)?.shift()
    if (!slot || slot.reference === null) return null
    used.push(slot.position)
    return slot.reference
  })
  return { body: replaced, used }
}

/** What became of one marker: stored under `id` with its `reference`, or refused. */
export type MarkerResult =
  { name: string; id: string; reference: string } | { name: string; reason: ImageFailureReason }

/** Slots of the markers of a note, from what became of each. */
export function markerSlots(results: readonly MarkerResult[]): MarkerSlot[] {
  return results.map((result) => ({
    name: result.name,
    reference: 'reference' in result ? result.reference : null,
  }))
}

/** Ids of the images stored whose reference was not written (`used`: positions written). */
export function unusedImageIds(results: readonly MarkerResult[], used: readonly number[]): string[] {
  const written = new Set(used)
  return results.flatMap((result, position) => ('id' in result && !written.has(position) ? [result.id] : []))
}

/**
 * Failures of the images of the note file `note`: those refused, and those
 * stored whose reference could not be written in the note (`storage`).
 */
export function imageFailures(
  note: string,
  results: readonly MarkerResult[],
  used: readonly number[]
): ImageFailure[] {
  const written = new Set(used)
  return results.flatMap((result, position): ImageFailure[] => {
    if ('reason' in result) return [{ note, name: result.name, reason: result.reason }]
    return written.has(position) ? [] : [{ note, name: result.name, reason: 'storage' }]
  })
}
