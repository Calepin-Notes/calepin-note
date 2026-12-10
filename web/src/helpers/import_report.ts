import type { SkippedFile } from './import_files'
import type { ImportedNote } from './import_note'
import type { ImportCounts } from './import_plan'

/**
 * Outcome of an import (SPEC §8.8), shown when it ends: what was created,
 * and everything that was left out, so nothing disappears silently.
 */
export interface ImportReport extends ImportCounts {
  /** Local images removed from the notes (attachments are not stored yet). */
  images: number
  /** Notes cut at the longest body a note can hold. */
  truncated: number
  skipped: SkippedFile[]
  /** Technical reason when the import stopped before its end. */
  failed?: string
}

export function emptyImportReport(skipped: readonly SkippedFile[] = []): ImportReport {
  return { notebooks: 0, notes: 0, tags: 0, images: 0, truncated: 0, skipped: [...skipped] }
}

/** The report after one more batch of notes was written. */
export function addImportBatch(
  report: ImportReport,
  notes: readonly ImportedNote[],
  created: ImportCounts
): ImportReport {
  return {
    ...report,
    notebooks: report.notebooks + created.notebooks,
    notes: report.notes + created.notes,
    tags: report.tags + created.tags,
    images: report.images + notes.reduce((sum, note) => sum + note.images, 0),
    truncated: report.truncated + notes.filter((note) => note.truncated).length,
  }
}

/** Whether the import changed nothing and has nothing to report. */
export function isEmptyImport(report: ImportReport): boolean {
  return report.notes === 0 && report.skipped.length === 0 && report.failed === undefined
}

/** Files read, parsed and written together: bounds memory and transaction size. */
export const importBatchSize = 200

/** `items` cut in consecutive groups of `size` at most. */
export function batches<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_unused, index) =>
    items.slice(index * size, (index + 1) * size)
  )
}
