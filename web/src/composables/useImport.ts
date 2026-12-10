import { nowIso } from '@/helpers/clock'
import type { SkippedFile } from '@/helpers/import_files'
import type { ImportedNote } from '@/helpers/import_note'
import { batches, importBatchSize } from '@/helpers/import_report'
import { collectSources, parseSource, type ImportSource } from '@/import/importer'
import { useImportsStore } from '@/stores/imports'

/**
 * Import of Markdown and HTML files, folders and ZIP archives (SPEC §8.8),
 * on the device: it works offline, and the notes sync like any other.
 */
export function useImport() {
  const imports = useImportsStore()

  async function readOrSkip(source: ImportSource, now: string): Promise<ImportedNote | SkippedFile> {
    try {
      return await parseSource(source, now)
    } catch {
      return { path: source.path, reason: 'unreadable' }
    }
  }

  /** Reads a batch one file after the other (bounded memory), then writes it. */
  async function importBatch(sources: readonly ImportSource[], targetId: string | null): Promise<void> {
    const now = nowIso()
    const notes: ImportedNote[] = []
    for (const source of sources) {
      const read = await readOrSkip(source, now)
      if ('reason' in read) imports.skip(read)
      else notes.push(read)
    }
    await imports.writeBatch(notes, targetId)
  }

  /**
   * Imports the picked files under `targetId` (`null`: the top level).
   * Ignored while another import runs. A failure keeps the batches already
   * written and is reported, never thrown.
   */
  async function importFiles(files: readonly File[], targetId: string | null): Promise<void> {
    if (!imports.begin()) return
    try {
      const { sources, skipped } = await collectSources(files)
      imports.expect(sources.length, skipped)
      for (const batch of batches(sources, importBatchSize)) await importBatch(batch, targetId)
      imports.finish()
    } catch (error) {
      imports.finish(error instanceof Error ? error.message : String(error))
    }
  }

  return { importFiles }
}
