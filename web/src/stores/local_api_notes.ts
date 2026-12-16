import { markRaw } from 'vue'
import { defineStore } from 'pinia'
import {
  appendToBody,
  changedNoteFields,
  entityFieldLimits,
  renderTemplate,
  tagLinkChanges,
  type Locale,
  type Note,
  type NoteStatus,
  type NoteTag,
  type Tag,
} from '@calepin/shared'
import { nowIso } from '@/helpers/clock'
import { buildNoteTag, buildTag, touch } from '@/helpers/entities'
import type { CreateNoteInput, SearchInput, UpdateNoteInput } from '@/helpers/local_api_input'
import { newNoteFields, resolveNotebook } from '@/helpers/local_api_library'
import { LocalApiError } from '@/helpers/local_api_routes'
import { refreshLocalIndex, searchLocalNotes, searchableNotes } from '@/helpers/local_api_search'
import { noteHitView, noteView, noteWriteView } from '@/helpers/local_api_views'
import { trashNotes } from '@/helpers/library_changes'
import { pastelForId } from '@/helpers/pastel'
import { NoteSearchIndex } from '@/helpers/search_index'
import { resolveTagNames } from '@/helpers/tags'
import { useLibraryStore } from './library'
import { acceptedStatusNames } from './search'
import { useTagsStore } from './tags'
import { useTemplatesStore } from './templates'

const notFound = () => new LocalApiError(404, 'not_found')

/**
 * A note read in a transaction, refused when missing (another tab may have
 * deleted it). Synchronous on purpose: awaiting a nested async function
 * would let the Dexie transaction commit early (see `queueWrites`).
 */
function liveNote(note: Note | undefined): Note {
  if (!note) throw notFound()
  return note
}

/**
 * The note routes of the desktop app's local HTTP server (SPEC §8.10):
 * reads and writes of the local database, each write with its outbox
 * entry in the same transaction (like an edit on screen), so a script
 * works offline and its changes sync later. Answers in the shapes of
 * `local_api_views`; refusals are `LocalApiError`s.
 */
export const useLocalApiNotesStore = defineStore('localApiNotes', () => {
  const library = useLibraryStore()
  const tags = useTagsStore()
  const templates = useTemplatesStore()

  const tagNamesOf = (noteId: string) => tags.tagsOf(noteId).map((tag) => tag.name)

  /** Kept between searches, per account: only changed notes are read again. */
  let index = markRaw(new NoteSearchIndex())
  let indexedUser: string | null = null

  async function searchNotes(input: SearchInput) {
    if (indexedUser !== library.userId) {
      index = markRaw(new NoteSearchIndex())
      indexedUser = library.userId
    }
    const notes = searchableNotes(library.notes)
    await refreshLocalIndex(index, notes, library.readNotes)
    const found = searchLocalNotes(notes, index, input, {
      notebooks: library.notebookRows,
      tags: library.tags,
      tagIdsByNote: tags.tagIdsByNote,
      statusNames: acceptedStatusNames,
    })
    // The excerpts come from the bodies the index has just read.
    return {
      notes: found.map((note) =>
        noteHitView({ ...note, body: index.body(note.id) ?? '' }, tagNamesOf(note.id))
      ),
    }
  }

  async function readNote(id: string) {
    const [note] = await library.readNotes([id])
    if (!note || note.deleted_at !== null) throw notFound()
    const notebook = library.notebookRows.find((candidate) => candidate.id === note.notebook_id)
    return noteView(note, notebook?.name ?? '', tagNamesOf(note.id))
  }

  /** New note; `locale` writes the dates of a template's placeholders. */
  async function createNote(input: CreateNoteInput, locale: Locale) {
    const template = input.template === undefined ? null : templates.byId.get(input.template)
    if (template === undefined) throw new LocalApiError(404, 'template_not_found')
    const rendered = template ? renderTemplate(template.body, { now: new Date(), locale }) : null
    const fields = newNoteFields(input, template, rendered)
    const notebook = resolveNotebook(library.notebooks, input.notebook)
    return noteWriteView(await templates.createNote(fields, notebook.id))
  }

  function newTag(name: string): Tag {
    const tag = buildTag(library.newContext(), name, 'mint')
    return { ...tag, color: pastelForId(tag.id) }
  }

  /**
   * Writes giving the note exactly the tags named (missing ones created),
   * from its current links and the stored tags. Synchronous: the reads are
   * awaited in the transaction itself (see `liveNote`).
   */
  function tagReplacement(
    noteId: string,
    names: readonly string[],
    known: { tags: Tag[]; links: NoteTag[] }
  ) {
    const { all, created } = resolveTagNames(known.tags, names, newTag)
    const current = known.links.map((link) => ({ id: link.id, tagId: link.tag_id }))
    const { add, remove } = tagLinkChanges(
      current,
      all.map((tag) => tag.id)
    )
    const now = nowIso()
    return [
      ...created.map((record) => ({ entity: 'tags' as const, record })),
      ...add.map((tagId) => ({
        entity: 'note_tags' as const,
        record: buildNoteTag(library.newContext(), noteId, tagId),
      })),
      ...known.links
        .filter((link) => remove.includes(link.id))
        .map((link) => ({ entity: 'note_tags' as const, record: touch(link, { deleted_at: now }, now) })),
    ]
  }

  /**
   * Changes a note read at `baseRevision`; a note changed since answers 409
   * with its current version and nothing is written. Tags, when given,
   * replace all of them.
   */
  async function updateNote(id: string, input: UpdateNoteInput) {
    return library.transact(async (tx) => {
      const note = liveNote(await tx.get('notes', id))
      if (note.revision !== input.baseRevision) {
        throw new LocalApiError(409, 'revision_conflict', { current: noteWriteView(note) })
      }
      const changes = changedNoteFields(note, { title: input.title, body: input.body, status: input.status })
      const written = Object.keys(changes).length > 0 ? touch<Note>(note, changes, nowIso()) : note
      if (written !== note) await tx.put([{ entity: 'notes', record: written }])
      if (input.tags) {
        const known = { tags: await tx.all('tags'), links: await tx.linksBy('note_id', [id]) }
        await tx.put(tagReplacement(id, input.tags, known))
      }
      return noteWriteView(written)
    })
  }

  async function appendToNote(id: string, text: string) {
    return library.transact(async (tx) => {
      const note = liveNote(await tx.get('notes', id))
      const body = appendToBody(note.body, text)
      if (body.length > entityFieldLimits.body) {
        throw new LocalApiError(422, 'invalid_input', { field: 'text', reason: 'too_long' })
      }
      const written = touch(note, { body }, nowIso())
      await tx.put([{ entity: 'notes', record: written }])
      return noteWriteView(written)
    })
  }

  async function setStatus(id: string, status: NoteStatus) {
    return library.transact(async (tx) => {
      const note = liveNote(await tx.get('notes', id))
      if (note.status === status) return noteWriteView(note)
      const written = touch(note, { status }, nowIso())
      await tx.put([{ entity: 'notes', record: written }])
      return noteWriteView(written)
    })
  }

  /** Moves a note to the trash (never deleted for good); one already there stays as it is. */
  async function trashNote(id: string) {
    return library.transact(async (tx) => {
      const note = liveNote(await tx.get('notes', id))
      const [written = note] = trashNotes([note], nowIso())
      if (written !== note) await tx.put([{ entity: 'notes', record: written }])
      return noteWriteView(written)
    })
  }

  return { searchNotes, readNote, createNote, updateNote, appendToNote, setStatus, trashNote }
})
