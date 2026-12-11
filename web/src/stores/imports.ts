import { ref } from 'vue'
import { defineStore } from 'pinia'
import { entityFieldLimits } from '@calepin/shared'
import type { SkippedFile } from '@/helpers/import_files'
import { replaceImageMarkers, type MarkerSlot } from '@/helpers/import_images'
import type { ImportedNote } from '@/helpers/import_note'
import { planImportChunk } from '@/helpers/import_plan'
import {
  addImportBatch,
  addImportImages,
  emptyImportReport,
  type ImageOutcome,
  type ImportReport,
  type ImportRunKind,
} from '@/helpers/import_report'
import { useLibraryStore } from './library'

export interface ImportProgress {
  done: number
  total: number
  /** Images attached so far. */
  images: number
}

/**
 * State of the import of files (SPEC §8.8): one at a time, its progress,
 * and the report of the last one. Notes are written to the local database
 * batch by batch; sync pushes them like any other local write. Their images
 * become attachments once the notes are written.
 */
export const useImportsStore = defineStore('imports', () => {
  const library = useLibraryStore()
  const busy = ref(false)
  const progress = ref<ImportProgress | null>(null)
  const report = ref<ImportReport | null>(null)
  let pending = emptyImportReport()

  /** Starts an import (or a re-attachment of images); `false` while another one runs. */
  function begin(kind: ImportRunKind = 'import'): boolean {
    if (busy.value) return false
    busy.value = true
    progress.value = null
    report.value = null
    pending = emptyImportReport([], kind)
    return true
  }

  /** Sets how many files will be read, and those already left out. */
  function expect(total: number, skipped: readonly SkippedFile[]): void {
    pending = emptyImportReport(skipped, pending.kind)
    progress.value = { done: 0, total, images: 0 }
  }

  /** One more file was handled without writing a note. */
  function advance(count = 1): void {
    if (progress.value) progress.value = { ...progress.value, done: progress.value.done + count }
  }

  /** Records a file that could not be read. */
  function skip(file: SkippedFile): void {
    pending = { ...pending, skipped: [...pending.skipped, file] }
    advance(1)
  }

  /**
   * Writes a batch of notes in one transaction, planned on the stored
   * notebooks and tags (another tab may have changed them meanwhile).
   * Resolves to the id of each note, in order.
   */
  async function writeBatch(notes: readonly ImportedNote[], targetId: string | null): Promise<string[]> {
    if (notes.length === 0) return []
    const plan = await library.transact(async (tx) => {
      const notebooks = await tx.all('notebooks')
      const fallback = notebooks.find((notebook) => notebook.is_default) ?? notebooks[0]
      if (!fallback) throw new Error('No notebook to import into')
      const plan = planImportChunk({
        notes,
        notebooks,
        tags: await tx.all('tags'),
        targetId,
        defaultNotebookId: fallback.id,
        newContext: library.newContext,
      })
      await tx.put(plan.writes)
      return plan
    })
    pending = addImportBatch(pending, notes, plan.created)
    advance(notes.length)
    return plan.noteIds
  }

  /**
   * Replaces image markers of a stored note by attachment references (see
   * `replaceImageMarkers`), on the body as it is now. Not an edit of the
   * note's text: `updated_at` keeps the date the import gave. Resolves to
   * the positions of the slots written; none when the note is gone or the
   * body would outgrow what a note can hold.
   */
  function writeImageReferences(noteId: string, slots: readonly MarkerSlot[]): Promise<number[]> {
    return library.transact(async (tx) => {
      const note = await tx.get('notes', noteId)
      if (!note) return []
      const { body, used } = replaceImageMarkers(note.body, slots)
      if (used.length === 0 || body.length > entityFieldLimits.body) return []
      await tx.put([{ entity: 'notes', record: { ...note, body } }])
      return used
    })
  }

  /** Records what became of the images of one note. */
  function recordImages(outcome: ImageOutcome): void {
    pending = addImportImages(pending, outcome)
    if (progress.value) {
      progress.value = { ...progress.value, images: progress.value.images + outcome.attached }
    }
  }

  /** Ends the import and publishes its report (`failed`: why it stopped early). */
  function finish(failed?: string): void {
    report.value = failed === undefined ? pending : { ...pending, failed }
    progress.value = null
    busy.value = false
  }

  function dismiss(): void {
    report.value = null
  }

  return {
    busy,
    progress,
    report,
    begin,
    expect,
    advance,
    skip,
    writeBatch,
    writeImageReferences,
    recordImages,
    finish,
    dismiss,
  }
})
