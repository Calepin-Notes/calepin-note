import { pathSegments } from '@/helpers/import_files'
import {
  dataUriFile,
  imageFailures,
  imageMarkerNames,
  markerSlots,
  markerTargets,
  unusedImageIds,
  type ImageFailureReason,
  type ImageIndex,
  type MarkerResult,
  type MarkerTarget,
} from '@/helpers/import_images'
import { useAttachmentsStore } from '@/stores/attachments'
import { useImportsStore } from '@/stores/imports'
import { useLibraryStore } from '@/stores/library'

/** A stored note and where the images of its file are. */
export interface NoteImages {
  noteId: string
  /** Path of the note file among the picked files. */
  path: string
  /** `data:` URIs of the note file, in order. */
  inline: readonly string[]
  /** Image files picked with the note file. */
  index: ImageIndex
}

/**
 * Images of imported notes (SPEC §8.8): each marker of a stored note whose
 * image is found becomes an attachment, through the same path as an image
 * pasted in the editor (resized, stored on the device, queued for upload),
 * so it works offline. A marker whose image cannot be attached stays, and
 * is reported with the reason.
 */
export function useImportImages() {
  const attachments = useAttachmentsStore()
  const imports = useImportsStore()
  const library = useLibraryStore()

  async function fileOf(target: MarkerTarget): Promise<File | ImageFailureReason> {
    if ('reason' in target) return target.reason
    if ('uri' in target) return dataUriFile(target.uri) ?? 'unreadable'
    try {
      return await target.image.file()
    } catch {
      return 'unreadable'
    }
  }

  async function attach(noteId: string, target: MarkerTarget): Promise<MarkerResult> {
    const file = await fileOf(target)
    if (typeof file === 'string') return { name: target.name, reason: file }
    const attached = await attachments.attachImage(noteId, file, { withinQuota: true })
    return { name: target.name, ...attached }
  }

  /**
   * Attaches the images the markers of a stored note name. Safe to run
   * again: a note without markers is left alone.
   */
  async function attachNoteImages(note: NoteImages): Promise<void> {
    const [stored] = await library.readNotes([note.noteId])
    const names = stored ? imageMarkerNames(stored.body) : []
    if (names.length === 0) return
    const targets = markerTargets(names, {
      folders: pathSegments(note.path).slice(0, -1),
      inline: note.inline,
      index: note.index,
    })
    const results: MarkerResult[] = []
    // One after the other: one decoded image in memory at a time.
    for (const target of targets) results.push(await attach(note.noteId, target))
    const used = await imports.writeImageReferences(note.noteId, markerSlots(results))
    await Promise.all(unusedImageIds(results, used).map((id) => attachments.remove(id)))
    imports.recordImages({ attached: used.length, failures: imageFailures(note.path, results, used) })
  }

  return { attachNoteImages }
}
