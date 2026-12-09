import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { Note, NoteTag, RenderedTemplate, Tag, Template } from '@calepin/shared'
import type { EntityWrite } from '@/db/writes'
import { nowIso } from '@/helpers/clock'
import { buildNote, buildNoteTag, buildTag, buildTemplate, touch } from '@/helpers/entities'
import { limitNoteText } from '@/helpers/field_limits'
import { isBlankNote } from '@/helpers/note_text'
import { findNotebookByPath } from '@/helpers/notebook_tree'
import { notebookInScope } from '@/helpers/note_placement'
import { pastelForId } from '@/helpers/pastel'
import { resolveTagNames } from '@/helpers/tags'
import { useLibraryStore } from './library'

/** Tags and links of a note, read in the transaction that writes. */
interface TransactionTags {
  tags: readonly Tag[]
  links: readonly NoteTag[]
}

export type TemplateChanges = Partial<Pick<Template, 'title' | 'body'>>

/**
 * Note templates (SPEC §8.6): the synced `templates` entity, notes created
 * or filled from a rendered template, and the picker's open state (opened
 * by Ctrl/Cmd+T or by the button of an empty note).
 */
export const useTemplatesStore = defineStore('templates', () => {
  const library = useLibraryStore()

  const all = computed(() =>
    library.templates.toSorted((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
  )
  const byId = computed(() => new Map(all.value.map((template) => [template.id, template])))

  const pickerOpen = ref(false)
  /** Empty note the picker fills; `null`: the chosen template creates a note. */
  const pickerNoteId = ref<string | null>(null)

  /**
   * Opens the template picker, to fill the empty note `noteId` or, without
   * it, to create a new note.
   */
  function openPicker(noteId: string | null = null): void {
    pickerNoteId.value = noteId
    pickerOpen.value = true
  }

  function closePicker(): void {
    pickerOpen.value = false
    pickerNoteId.value = null
  }

  // Sign-out or another account: the picker and the note it was opened for
  // belong to the previous one.
  watch(() => library.userId, closePicker)

  async function create(title: string, body = ''): Promise<Template> {
    const record = buildTemplate(library.newContext(), { title, body })
    await library.transact((tx) => tx.put([{ entity: 'templates', record }]))
    return record
  }

  /**
   * New template holding a note's stored title and body (`untitled` names
   * it when the note has no title); `null` when the note is gone.
   */
  async function createFromNote(noteId: string, untitled: string): Promise<Template | null> {
    const context = library.newContext()
    return library.transact(async (tx) => {
      const note = await tx.get('notes', noteId)
      if (!note) return null
      const record = buildTemplate(context, { title: note.title.trim() || untitled, body: note.body })
      await tx.put([{ entity: 'templates', record }])
      return record
    })
  }

  async function update(id: string, changes: TemplateChanges): Promise<void> {
    await library.transact(async (tx) => {
      const template = await tx.get('templates', id)
      if (!template) return
      const trimmed = changes.title === undefined ? {} : { title: changes.title.trim() }
      const fields = limitNoteText({ ...changes, ...trimmed })
      await tx.put([{ entity: 'templates', record: touch(template, fields, nowIso()) }])
    })
  }

  async function remove(id: string): Promise<void> {
    await library.transact(async (tx) => {
      const template = await tx.get('templates', id)
      if (!template) return
      const now = nowIso()
      await tx.put([{ entity: 'templates', record: touch(template, { deleted_at: now }, now) }])
    })
  }

  function newTag(name: string): Tag {
    const tag = buildTag(library.newContext(), name, 'mint')
    return { ...tag, color: pastelForId(tag.id) }
  }

  /**
   * Writes giving `noteId` the tags named by the template: missing tags
   * created, links it lacks added. Needs fresh entity ids (hence here).
   */
  function tagWrites(noteId: string, names: readonly string[], known: TransactionTags): EntityWrite[] {
    const { all: tags, created } = resolveTagNames(known.tags, names, newTag)
    const linked = new Set(known.links.map((link) => link.tag_id))
    const links = tags
      .filter((tag) => !linked.has(tag.id))
      .map((tag) => buildNoteTag(library.newContext(), noteId, tag.id))
    return [
      ...created.map((record) => ({ entity: 'tags' as const, record })),
      ...links.map((record) => ({ entity: 'note_tags' as const, record })),
    ]
  }

  /**
   * New note from a rendered template, with its tags, in the template's
   * notebook when it exists (and lies in the active workspace `scope`),
   * otherwise in `fallbackNotebookId`.
   */
  async function createNote(
    rendered: RenderedTemplate,
    fallbackNotebookId: string,
    scope: ReadonlySet<string> | null = null
  ): Promise<Note> {
    const context = library.newContext()
    return library.transact(async (tx) => {
      // Reads awaited right here: awaiting a nested async function would let
      // the Dexie transaction commit early (see `queueWrites`).
      const notebooks = await tx.all('notebooks')
      const known = { tags: await tx.all('tags'), links: [] }
      const named = findNotebookByPath(notebooks, rendered.notebook ?? [])?.id
      const notebookId = notebookInScope(named, scope) ?? fallbackNotebookId
      const { title, body } = rendered
      const note = buildNote(context, { notebookId, title, body, status: rendered.status ?? undefined })
      await tx.put([{ entity: 'notes', record: note }, ...tagWrites(note.id, rendered.tags, known)])
      return note
    })
  }

  /**
   * Fills an empty note from a rendered template, moving it to the
   * template's notebook when that one lies in the active workspace `scope`;
   * returns false when the note is gone, in the trash or no longer empty
   * (nothing is overwritten).
   */
  async function fillNote(
    noteId: string,
    rendered: RenderedTemplate,
    scope: ReadonlySet<string> | null = null
  ): Promise<boolean> {
    return library.transact(async (tx) => {
      const note = await tx.get('notes', noteId)
      if (!note || note.trashed_at || !isBlankNote(note)) return false
      const named = findNotebookByPath(await tx.all('notebooks'), rendered.notebook ?? [])?.id
      const notebookId = notebookInScope(named, scope)
      const known = { tags: await tx.all('tags'), links: await tx.linksBy('note_id', [noteId]) }
      const changes: Partial<Note> = {
        ...limitNoteText({ title: rendered.title, body: rendered.body }),
        ...(rendered.status ? { status: rendered.status } : {}),
        ...(notebookId ? { notebook_id: notebookId } : {}),
      }
      const record = touch(note, changes, nowIso())
      await tx.put([{ entity: 'notes', record }, ...tagWrites(noteId, rendered.tags, known)])
      return true
    })
  }

  return {
    all,
    byId,
    pickerOpen,
    pickerNoteId,
    openPicker,
    closePicker,
    create,
    createFromNote,
    update,
    remove,
    createNote,
    fillNote,
  }
})
