import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { Note, Notebook, NoteTag, RenderedTemplate, Tag, Template } from '@calepin/shared'
import type { EntityWrite } from '@/db/writes'
import { nowIso } from '@/helpers/clock'
import { buildNote, buildNotebook, buildNoteTag, buildTag, buildTemplate, touch } from '@/helpers/entities'
import { limitNoteText } from '@/helpers/field_limits'
import { isBlankNote } from '@/helpers/note_text'
import { nextChildPosition } from '@/helpers/notebook_tree'
import { planTemplateNotebook } from '@/helpers/template_notebook'
import { pastelForId } from '@/helpers/pastel'
import { parseFlag, preferenceKey } from '@/helpers/preferences'
import { useStoredRef } from '@/composables/useStoredRef'
import { resolveTagNames } from '@/helpers/tags'
import type { CatalogTemplate } from '@/templates_catalog/catalog'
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
  /** The picker also offers a blank note, as its first choice (the "New note" button). */
  const pickerOffersBlank = ref(false)
  /** The picker opens on the first gallery entry (the "New note" menu's gallery item). */
  const pickerStartsOnGallery = ref(false)
  /** Message the picker opens with: why a template chosen elsewhere (the "New note" menu) was not used. */
  const pickerErrorKey = ref<string | null>(null)
  /** Bumped to bring the gallery into view again (the palette command, already on its page). */
  const galleryRequest = ref(0)
  /**
   * Whether the picker and the "New note" menu show the template gallery
   * (on by default, remembered per user on this device); the Templates
   * settings always show it.
   */
  const showGallery = useStoredRef(
    () => preferenceKey(library.userId, 'templates.showGallery'),
    (raw) => parseFlag(raw, true)
  )

  /**
   * Opens the template picker, to fill the empty note `noteId` or, without
   * it, to create a new note; `offersBlank` adds the blank note to the choices,
   * `startsOnGallery` highlights the first gallery entry, `errorKey` is the
   * message it opens with.
   */
  function openPicker(
    noteId: string | null = null,
    {
      offersBlank = false,
      startsOnGallery = false,
      errorKey = null,
    }: { offersBlank?: boolean; startsOnGallery?: boolean; errorKey?: string | null } = {}
  ): void {
    pickerNoteId.value = noteId
    pickerOffersBlank.value = offersBlank
    pickerStartsOnGallery.value = startsOnGallery
    pickerErrorKey.value = errorKey
    pickerOpen.value = true
  }

  function closePicker(): void {
    pickerOpen.value = false
    pickerNoteId.value = null
    pickerOffersBlank.value = false
    pickerStartsOnGallery.value = false
    pickerErrorKey.value = null
  }

  function requestGallery(): void {
    galleryRequest.value += 1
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
   * Copies a gallery entry into the user's templates (SPEC §8.6). The copy
   * keeps the entry's key, so the gallery shows it as added; adding the
   * same entry again makes another copy.
   */
  async function addFromCatalog(entry: Pick<CatalogTemplate, 'key' | 'title' | 'body'>): Promise<Template> {
    const record = buildTemplate(library.newContext(), {
      title: entry.title,
      body: entry.body,
      catalogKey: entry.key,
    })
    await library.transact((tx) => tx.put([{ entity: 'templates', record }]))
    return record
  }

  /** Keys of the gallery entries the user has a live copy of. */
  const catalogKeys = computed(
    () => new Set(all.value.flatMap((template) => (template.catalog_key ? [template.catalog_key] : [])))
  )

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
   * Notebook a rendered template names (see `planTemplateNotebook`), with
   * the writes creating it and its missing parents; `id` is `null` when the
   * caller's notebook should be used. Needs fresh entity ids (hence here).
   */
  function templateNotebook(
    notebooks: readonly Notebook[],
    rendered: RenderedTemplate,
    scope: ReadonlySet<string> | null
  ): { id: string | null; writes: EntityWrite[] } {
    const plan = planTemplateNotebook(notebooks, rendered.notebook ?? [], scope)
    if (!plan) return { id: null, writes: [] }
    if (plan.kind === 'existing') return { id: plan.id, writes: [] }
    const chain = plan.names.reduce<Notebook[]>((built, name) => {
      const parentId = built.at(-1)?.id ?? plan.parentId
      const position = built.length === 0 ? nextChildPosition(notebooks, parentId) : 1
      return [...built, buildNotebook(library.newContext(), { name, parentId, position })]
    }, [])
    const writes = chain.map((record) => ({ entity: 'notebooks' as const, record }))
    return { id: chain.at(-1)?.id ?? null, writes }
  }

  /**
   * New note from a rendered template, with its tags, in the template's
   * notebook (created when missing) when it lies in the active workspace
   * `scope`, otherwise in `fallbackNotebookId`.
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
      const placed = templateNotebook(notebooks, rendered, scope)
      const notebookId = placed.id ?? fallbackNotebookId
      const { title, body } = rendered
      const note = buildNote(context, { notebookId, title, body, status: rendered.status ?? undefined })
      const writes = [...placed.writes, { entity: 'notes' as const, record: note }]
      await tx.put([...writes, ...tagWrites(note.id, rendered.tags, known)])
      return note
    })
  }

  /**
   * Fills an empty note from a rendered template, moving it to the
   * template's notebook (created when missing) when that one lies in the
   * active workspace `scope`;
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
      const placed = templateNotebook(await tx.all('notebooks'), rendered, scope)
      const known = { tags: await tx.all('tags'), links: await tx.linksBy('note_id', [noteId]) }
      const changes: Partial<Note> = {
        ...limitNoteText({ title: rendered.title, body: rendered.body }),
        ...(rendered.status ? { status: rendered.status } : {}),
        ...(placed.id ? { notebook_id: placed.id } : {}),
      }
      const record = touch(note, changes, nowIso())
      const writes = [...placed.writes, { entity: 'notes' as const, record }]
      await tx.put([...writes, ...tagWrites(noteId, rendered.tags, known)])
      return true
    })
  }

  return {
    all,
    byId,
    pickerOpen,
    pickerNoteId,
    pickerOffersBlank,
    pickerStartsOnGallery,
    pickerErrorKey,
    galleryRequest,
    requestGallery,
    showGallery,
    openPicker,
    closePicker,
    create,
    addFromCatalog,
    catalogKeys,
    createFromNote,
    update,
    remove,
    createNote,
    fillNote,
  }
})
