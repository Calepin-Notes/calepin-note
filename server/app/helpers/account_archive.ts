import {
  accountArchiveEntries,
  accountArchiveNotePath,
  accountExportFormat,
  exportFileMarkdown,
  exportLayout,
  type AccountExportManifest,
  type Note,
} from '@calepin/shared'
import type { AccountArchivePlan, AccountExportSnapshot } from '#types/account_export'

/**
 * Pure rules of the full account export (SPEC §8.8, §9 `GET /api/export`).
 * Same choice as the offline « Exporter tout »: notes in the trash or
 * deleted are not exported, and neither is what hangs off them (tag
 * links, attachments, history, public links). Agent activity stays whole:
 * it is a log of the account, not part of a note.
 */

const isExported = (note: Note) => note.deleted_at === null && note.trashed_at === null

/** The snapshot without trashed or deleted notes nor their dependent rows. */
export function exportedSnapshot(snapshot: AccountExportSnapshot): AccountExportSnapshot {
  const notes = snapshot.notes.filter(isExported)
  const ids = new Set(notes.map((note) => note.id))
  const ofExportedNote = (row: { note_id: string }) => ids.has(row.note_id)
  return {
    ...snapshot,
    notes,
    note_tags: snapshot.note_tags.filter(ofExportedNote),
    attachments: snapshot.attachments.filter(ofExportedNote),
    revisions: snapshot.revisions.filter(ofExportedNote),
    shared_links: snapshot.shared_links.filter(ofExportedNote),
  }
}

/**
 * The Markdown tree, laid out exactly like the offline export (shared
 * `exportLayout` and `exportFileMarkdown`), under the `notes` folder.
 */
export function planAccountArchive(snapshot: AccountExportSnapshot): AccountArchivePlan {
  const layout = exportLayout(
    {
      notebooks: snapshot.notebooks,
      notes: snapshot.notes,
      tags: snapshot.tags,
      noteTags: snapshot.note_tags,
    },
    { extension: '.md' }
  )
  const files = layout.files.map((file) => ({
    path: accountArchiveNotePath(file.path),
    content: exportFileMarkdown(file),
    mtime: file.note.updated_at,
    noteId: file.note.id,
  }))
  return {
    folders: [accountArchiveEntries.notes, ...layout.folders.map(accountArchiveNotePath)],
    files: files.map(({ noteId: _noteId, ...file }) => file),
    notePaths: new Map(files.map((file) => [file.noteId, file.path])),
  }
}

/**
 * Contents of `account.json`: each exported note with its archive path
 * (its body is in the file), each attachment with the path of its file
 * (`null` when the file could not be read).
 */
export function accountManifest(
  snapshot: AccountExportSnapshot,
  paths: {
    exportedAt: string
    notes: ReadonlyMap<string, string>
    attachments: ReadonlyMap<string, string>
  }
): AccountExportManifest {
  return {
    format: accountExportFormat.name,
    version: accountExportFormat.version,
    exported_at: paths.exportedAt,
    ...snapshot,
    notes: snapshot.notes
      .filter((note) => paths.notes.has(note.id))
      .map(({ body: _body, ...note }) => ({ ...note, path: paths.notes.get(note.id)! })),
    attachments: snapshot.attachments.map((attachment) => ({
      ...attachment,
      path: paths.attachments.get(attachment.id) ?? null,
    })),
  }
}

/**
 * Response headers of the archive: a download named `fileName` (ASCII:
 * brand slug and date), never stored by a shared cache.
 */
export function accountArchiveHeaders(fileName: string): Record<string, string> {
  return {
    'Content-Type': 'application/zip',
    'Content-Disposition': `attachment; filename="${fileName}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  }
}
