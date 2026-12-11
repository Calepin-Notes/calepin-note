import type { SkippedFile } from './import_files'
import type { ImageFailure } from './import_images'
import type { ImportedNote } from './import_note'
import type { ImportCounts } from './import_plan'

/**
 * Outcome of an import (SPEC §8.8), shown when it ends: what was created,
 * and everything that was left out, so nothing disappears silently.
 */
export interface ImportReport extends ImportCounts {
  /** An import of notes, or images re-attached to notes imported earlier. */
  kind: ImportRunKind
  /** Local images stored as attachments of their note. */
  images: number
  /** Local images left as markers in their note, with the reason. */
  imageFailures: ImageFailure[]
  /** Notes cut at the longest body a note can hold. */
  truncated: number
  skipped: SkippedFile[]
  /** Technical reason when the import stopped before its end. */
  failed?: string
}

export type ImportRunKind = 'import' | 'reattach'

export function emptyImportReport(
  skipped: readonly SkippedFile[] = [],
  kind: ImportRunKind = 'import'
): ImportReport {
  return {
    kind,
    notebooks: 0,
    notes: 0,
    tags: 0,
    images: 0,
    imageFailures: [],
    truncated: 0,
    skipped: [...skipped],
  }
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
    truncated: report.truncated + notes.filter((note) => note.truncated).length,
  }
}

/** What became of the images of one note. */
export interface ImageOutcome {
  attached: number
  failures: readonly ImageFailure[]
}

/** The report after the images of one more note were handled. */
export function addImportImages(report: ImportReport, outcome: ImageOutcome): ImportReport {
  return {
    ...report,
    images: report.images + outcome.attached,
    imageFailures: [...report.imageFailures, ...outcome.failures],
  }
}

/** Whether the run changed nothing and has nothing to report. */
export function isEmptyImport(report: ImportReport): boolean {
  return (
    report.notes === 0 &&
    report.images === 0 &&
    report.imageFailures.length === 0 &&
    report.skipped.length === 0 &&
    report.failed === undefined
  )
}

/** Files read, parsed and written together: bounds memory and transaction size. */
export const importBatchSize = 200

/** `items` cut in consecutive groups of `size` at most. */
export function batches<T>(items: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_unused, index) =>
    items.slice(index * size, (index + 1) * size)
  )
}
