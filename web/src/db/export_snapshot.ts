import type { ExportLibrary } from '@calepin/shared'
import type { LocalDatabase } from './database'

/**
 * Everything an export needs, read in bulk (one `toArray` per table) in a
 * single read transaction, so the archive is a consistent snapshot even
 * while sync writes. Filtering (deleted, trashed) is left to the layout.
 */
export function readExportLibrary(db: LocalDatabase): Promise<ExportLibrary> {
  return db.transaction('r', [db.notebooks, db.notes, db.tags, db.note_tags], async () => {
    const [notebooks, notes, tags, noteTags] = await Promise.all([
      db.notebooks.toArray(),
      db.notes.toArray(),
      db.tags.toArray(),
      db.note_tags.toArray(),
    ])
    return { notebooks, notes, tags, noteTags }
  })
}

/**
 * What a single note's export needs: the note, the notebooks (for its
 * path) and its own tag links and tags only.
 */
export function readNoteExport(db: LocalDatabase, noteId: string): Promise<ExportLibrary> {
  return db.transaction('r', [db.notebooks, db.notes, db.tags, db.note_tags], async () => {
    const [note, notebooks, noteTags] = await Promise.all([
      db.notes.get(noteId),
      db.notebooks.toArray(),
      db.note_tags.where('note_id').equals(noteId).toArray(),
    ])
    const tags = await db.tags.bulkGet(noteTags.map((link) => link.tag_id))
    return {
      notebooks,
      notes: note ? [note] : [],
      tags: tags.filter((tag) => tag !== undefined),
      noteTags,
    }
  })
}
