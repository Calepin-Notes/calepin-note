import { ref } from 'vue'
import { defineStore } from 'pinia'
import type { SkippedFile } from '@/helpers/import_files'
import type { ImportedNote } from '@/helpers/import_note'
import { planImportChunk } from '@/helpers/import_plan'
import { addImportBatch, emptyImportReport, type ImportReport } from '@/helpers/import_report'
import { useLibraryStore } from './library'

export interface ImportProgress {
  done: number
  total: number
}

/**
 * State of the import of files (SPEC §8.8): one at a time, its progress,
 * and the report of the last one. Notes are written to the local database
 * batch by batch; sync pushes them like any other local write.
 */
export const useImportsStore = defineStore('imports', () => {
  const library = useLibraryStore()
  const busy = ref(false)
  const progress = ref<ImportProgress | null>(null)
  const report = ref<ImportReport | null>(null)
  let pending = emptyImportReport()

  /** Starts an import; `false` while another one runs. */
  function begin(): boolean {
    if (busy.value) return false
    busy.value = true
    progress.value = null
    report.value = null
    pending = emptyImportReport()
    return true
  }

  /** Sets how many files will be read, and those already left out. */
  function expect(total: number, skipped: readonly SkippedFile[]): void {
    pending = emptyImportReport(skipped)
    progress.value = { done: 0, total }
  }

  function advance(count: number): void {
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
   */
  async function writeBatch(notes: readonly ImportedNote[], targetId: string | null): Promise<void> {
    if (notes.length === 0) return
    const created = await library.transact(async (tx) => {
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
      return plan.created
    })
    pending = addImportBatch(pending, notes, created)
    advance(notes.length)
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

  return { busy, progress, report, begin, expect, skip, writeBatch, finish, dismiss }
})
