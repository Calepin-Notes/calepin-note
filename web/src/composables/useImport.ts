import { nowIso } from '@/helpers/clock'
import type { ImportInput, SkippedFile } from '@/helpers/import_files'
import { imageMarkerNames } from '@/helpers/import_images'
import type { ImportedNote } from '@/helpers/import_note'
import { findImportedNotes, findMovedNote } from '@/helpers/import_plan'
import { batches, importBatchSize } from '@/helpers/import_report'
import { createPacer } from '@/helpers/pacer'
import { collectSources, parseSource, type ImportSource } from '@/import/importer'
import { useImportsStore } from '@/stores/imports'
import { useLibraryStore } from '@/stores/library'
import { useImportImages } from './useImportImages'

interface ReadNote {
  note: ImportedNote
  source: ImportSource
}

/**
 * Import of Markdown and HTML files, folders and ZIP archives (SPEC §8.8),
 * on the device: it works offline, and the notes sync like any other. The
 * images picked with the notes become their attachments.
 */
export function useImport() {
  const imports = useImportsStore()
  const library = useLibraryStore()
  const { attachNoteImages } = useImportImages()

  /**
   * Reading stays on the main thread: only HTML is slow to convert, and that
   * needs the DOM (issue #78). Pauses keep the app responsive meanwhile.
   */
  const pace = createPacer()

  async function readOrSkip(source: ImportSource, now: string): Promise<ImportedNote | SkippedFile> {
    await pace()
    try {
      return await parseSource(source, now)
    } catch {
      return { path: source.path, reason: 'unreadable' }
    }
  }

  function attachImagesOf({ note, source }: ReadNote, noteId: string): Promise<void> {
    return attachNoteImages({ noteId, path: note.path, inline: note.inlineImages, index: source.images })
  }

  /**
   * Reads a batch one file after the other (bounded memory), writes it,
   * then attaches the images: an attachment needs its note stored first.
   */
  async function importBatch(sources: readonly ImportSource[], targetId: string | null): Promise<void> {
    const now = nowIso()
    const read: ReadNote[] = []
    for (const source of sources) {
      const note = await readOrSkip(source, now)
      if ('reason' in note) imports.skip(note)
      else read.push({ note, source })
    }
    const ids = await imports.writeBatch(
      read.map((item) => item.note),
      targetId
    )
    for (const [index, item] of read.entries()) {
      const noteId = ids[index]
      if (noteId !== undefined && item.note.images > 0) await attachImagesOf(item, noteId)
    }
  }

  /** Runs one import or re-attachment; a failure is reported, never thrown. */
  async function run(work: () => Promise<void>): Promise<void> {
    try {
      await work()
      imports.finish()
    } catch (error) {
      imports.finish(error instanceof Error ? error.message : String(error))
    }
  }

  /**
   * Imports the picked files under `targetId` (`null`: the top level). Dropped
   * folders may still be read (a promise): the import counts as running.
   * Ignored while another import runs. A failure keeps the batches already
   * written and is reported, never thrown.
   */
  async function importFiles(
    files: readonly ImportInput[] | Promise<readonly ImportInput[]>,
    targetId: string | null
  ): Promise<void> {
    if (!imports.begin()) return
    await run(async () => {
      const { sources, skipped } = await collectSources(await files)
      imports.expect(sources.length, skipped)
      for (const batch of batches(sources, importBatchSize)) await importBatch(batch, targetId)
    })
  }

  /** Ids of the notes an earlier import wrote for a file: where it put them, else renamed or moved since. */
  async function importedNoteIds(note: ImportedNote, targetId: string | null): Promise<string[]> {
    const fallback = library.notebooks.find((notebook) => notebook.is_default) ?? library.notebooks[0]
    const inPlace = findImportedNotes({
      note,
      notes: library.notes,
      notebooks: library.notebooks,
      targetId,
      defaultNotebookId: fallback?.id ?? '',
    })
    if (inPlace.length > 0) return inPlace.map((item) => item.id)
    // Bodies are read only for the few notes with the creation date of the file.
    const sameDate = library.notes.filter((item) => item.created_at === note.created_at)
    const bodies = await library.readNotes(sameDate.map((item) => item.id))
    const moved = findMovedNote(
      { created_at: note.created_at, images: imageMarkerNames(note.body) },
      bodies.map((item) => ({ ...item, images: imageMarkerNames(item.body) }))
    )
    return moved ? [moved.id] : []
  }

  /** Attaches the images of one note file to the notes an earlier import wrote for it. */
  async function reattachSource(source: ImportSource, targetId: string | null): Promise<void> {
    const note = await readOrSkip(source, nowIso())
    if ('reason' in note || note.images === 0) return
    const stored = await importedNoteIds(note, targetId)
    if (stored.length === 0) {
      const failures = imageMarkerNames(note.body).map((name) => ({
        note: note.path,
        name,
        reason: 'note_missing' as const,
      }))
      return imports.recordImages({ attached: 0, failures })
    }
    for (const id of stored) await attachImagesOf({ note, source }, id)
  }

  /**
   * Attaches images to notes imported earlier, from the same files picked
   * again with the same target: the markers whose image is found become
   * attachments, the others stay. No note is created; running it again
   * changes nothing more.
   */
  async function reattachImages(files: readonly File[], targetId: string | null): Promise<void> {
    if (!imports.begin('reattach')) return
    await run(async () => {
      const { sources } = await collectSources(files)
      imports.expect(sources.length, [])
      for (const source of sources) {
        await reattachSource(source, targetId)
        imports.advance()
      }
    })
  }

  return { importFiles, reattachImages }
}
