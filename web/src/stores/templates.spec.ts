import { afterEach, beforeEach, expect, test } from 'vitest'
import type { RenderedTemplate } from '@calepin/shared'
// Loaded first: the test library installs fake-indexeddb before Dexie is used.
import { eventually, startTestLibrary } from '@/test/library'
import { useLocalDatabase } from '@/db/session'
import { preferenceKey } from '@/helpers/preferences'
import { useLibraryStore } from './library'
import { useNotebooksStore } from './notebooks'
import { useNotesStore } from './notes'
import { useTagsStore } from './tags'
import { useTemplatesStore } from './templates'

let inboxId: string

beforeEach(async () => {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  inboxId = notebooks.defaultNotebook?.id ?? ''
})
afterEach(() => useLibraryStore().stop())

function rendered(overrides: Partial<RenderedTemplate> = {}): RenderedTemplate {
  return { title: 'Meeting', body: '# Agenda', tags: [], notebook: null, status: null, ...overrides }
}

async function outboxEntities(): Promise<string[]> {
  return (await useLocalDatabase().outbox.toArray()).map((entry) => entry.entity)
}

test('creates templates sorted by title, each with its outbox entry', async () => {
  const templates = useTemplatesStore()

  await templates.create('  Weekly ', 'body')
  await templates.create('Daily')

  await eventually(() => expect(templates.all.map((template) => template.title)).toEqual(['Daily', 'Weekly']))
  expect((await outboxEntities()).filter((entity) => entity === 'templates')).toHaveLength(2)
})

test('renames and edits a template without touching the other field', async () => {
  const templates = useTemplatesStore()
  const template = await templates.create('Daily', '# Day')

  await templates.update(template.id, { title: ' Journal ' })
  await templates.update(template.id, { body: '# Today' })

  await eventually(() =>
    expect(templates.byId.get(template.id)).toMatchObject({ title: 'Journal', body: '# Today' })
  )
})

test('soft-deletes a template', async () => {
  const templates = useTemplatesStore()
  const template = await templates.create('Daily')
  await eventually(() => expect(templates.all).toHaveLength(1))

  await templates.remove(template.id)

  await eventually(() => expect(templates.all).toEqual([]))
  const stored = await useLibraryStore().transact((tx) => tx.all('templates'))
  expect(stored).toEqual([])
})

test('opens the picker for a new note or for an empty note, and closes it', () => {
  const templates = useTemplatesStore()

  templates.openPicker()
  expect([templates.pickerOpen, templates.pickerNoteId]).toEqual([true, null])
  templates.openPicker('note-1')
  expect(templates.pickerNoteId).toBe('note-1')
  templates.closePicker()

  expect([templates.pickerOpen, templates.pickerNoteId]).toEqual([false, null])
})

test('closes the picker when the account changes', async () => {
  const templates = useTemplatesStore()
  templates.openPicker('note-1')

  await useLibraryStore().stop()

  await eventually(() => expect([templates.pickerOpen, templates.pickerNoteId]).toEqual([false, null]))
})

test('creates the note in the fallback notebook when the template names one outside the workspace', async () => {
  const notebooks = useNotebooksStore()
  const work = await notebooks.create({ name: 'Work', parentId: null })

  const note = await useTemplatesStore().createNote(
    rendered({ notebook: ['Work'] }),
    inboxId,
    new Set([inboxId])
  )

  expect(note.notebook_id).toBe(inboxId)
  expect(work.id).not.toBe(inboxId)
})

test('leaves a filled note in its notebook when the template names one outside the workspace', async () => {
  await useNotebooksStore().create({ name: 'Work', parentId: null })
  const note = await useNotesStore().create(inboxId)

  await useTemplatesStore().fillNote(note.id, rendered({ notebook: ['Work'] }), new Set([inboxId]))

  await eventually(() => expect(useNotesStore().byId.get(note.id)?.title).toBe('Meeting'))
  expect(useNotesStore().byId.get(note.id)?.notebook_id).toBe(inboxId)
})

test('creates a note from a template with its status, its notebook and its tags', async () => {
  const notebooks = useNotebooksStore()
  const work = await notebooks.create({ name: 'Work', parentId: null })
  const tags = useTagsStore()
  await tags.addToNotes([(await useNotesStore().create(inboxId)).id], 'Team')
  const templates = useTemplatesStore()

  const note = await templates.createNote(
    rendered({ status: 'active', notebook: ['work'], tags: ['team', 'meeting'] }),
    inboxId
  )

  await eventually(() => expect(tags.tagsOf(note.id).map((tag) => tag.name)).toEqual(['meeting', 'Team']))
  expect(useNotesStore().byId.get(note.id)).toMatchObject({
    title: 'Meeting',
    excerpt: 'Agenda',
    status: 'active',
    notebook_id: work.id,
  })
  expect(tags.all).toHaveLength(2)
})

test('creates the missing notebook a template names, with its missing parents', async () => {
  const notebooks = useNotebooksStore()
  const work = await notebooks.create({ name: 'Work', parentId: null })

  const note = await useTemplatesStore().createNote(
    rendered({ notebook: ['Work', 'Clients', 'Acme'] }),
    inboxId
  )

  await eventually(() => expect(notebooks.byId.get(note.notebook_id)?.name).toBe('Acme'))
  const clients = notebooks.byId.get(notebooks.byId.get(note.notebook_id)?.parent_id ?? '')
  expect(clients).toMatchObject({ name: 'Clients', parent_id: work.id })
  expect(note.status).toBe('none')
})

test('creates a missing notebook inside the workspace root', async () => {
  const notebooks = useNotebooksStore()

  const note = await useTemplatesStore().createNote(
    rendered({ notebook: ['Nowhere'] }),
    inboxId,
    new Set([inboxId])
  )

  await eventually(() =>
    expect(notebooks.byId.get(note.notebook_id)).toMatchObject({ name: 'Nowhere', parent_id: inboxId })
  )
})

test('moves a filled note to the missing notebook it creates', async () => {
  const notebooks = useNotebooksStore()
  const note = await useNotesStore().create(inboxId)

  await useTemplatesStore().fillNote(note.id, rendered({ notebook: ['Travail'] }))

  await eventually(() => expect(useNotesStore().byId.get(note.id)?.title).toBe('Meeting'))
  const notebookId = useNotesStore().byId.get(note.id)?.notebook_id ?? ''
  expect(notebooks.byId.get(notebookId)).toMatchObject({ name: 'Travail', parent_id: null })
})

test('fills an empty note, adding only the tags it lacks', async () => {
  const notes = useNotesStore()
  const tags = useTagsStore()
  const note = await notes.create(inboxId)
  await tags.addToNotes([note.id], 'idea')

  const filled = await useTemplatesStore().fillNote(
    note.id,
    rendered({ status: 'on_hold', tags: ['Idea', 'todo'] })
  )

  expect(filled).toBe(true)
  await eventually(() =>
    expect(notes.byId.get(note.id)).toMatchObject({ title: 'Meeting', status: 'on_hold' })
  )
  await eventually(() => expect(tags.tagsOf(note.id).map((tag) => tag.name)).toEqual(['idea', 'todo']))
  expect(useLibraryStore().noteTags).toHaveLength(2)
})

test('never overwrites a note that is no longer empty', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId, { title: 'Typed meanwhile' })

  expect(await useTemplatesStore().fillNote(note.id, rendered())).toBe(false)
  expect(await useTemplatesStore().fillNote('missing', rendered())).toBe(false)
})

test('saves a note as a template, naming an untitled one', async () => {
  const notes = useNotesStore()
  const templates = useTemplatesStore()
  const note = await notes.create(inboxId)
  await notes.update(note.id, { body: '- [ ] task' })

  const template = await templates.createFromNote(note.id, 'Untitled')

  expect(template).toMatchObject({ title: 'Untitled', body: '- [ ] task' })
  expect(await templates.createFromNote('missing', 'Untitled')).toBeNull()
})

test('opens the picker on the gallery when asked, and forgets it on close', () => {
  const templates = useTemplatesStore()

  templates.openPicker()
  expect(templates.pickerStartsOnGallery).toBe(false)
  templates.openPicker(null, { startsOnGallery: true })
  expect([templates.pickerOpen, templates.pickerStartsOnGallery]).toEqual([true, true])
  templates.closePicker()

  expect([templates.pickerOpen, templates.pickerStartsOnGallery]).toEqual([false, false])
})

test('a template created by hand has no gallery key', async () => {
  const templates = useTemplatesStore()

  const template = await templates.create('Daily')

  expect(template.catalog_key).toBeNull()
  expect(templates.catalogKeys.size).toBe(0)
})

test('copies a gallery entry with its key, and marks the key as added', async () => {
  const templates = useTemplatesStore()

  const template = await templates.addFromCatalog({ key: 'bug-report', title: ' Bug report ', body: '# Bug' })

  await eventually(() =>
    expect(templates.byId.get(template.id)).toMatchObject({
      title: 'Bug report',
      body: '# Bug',
      catalog_key: 'bug-report',
    })
  )
  expect([...templates.catalogKeys]).toEqual(['bug-report'])
  expect((await outboxEntities()).filter((entity) => entity === 'templates')).toHaveLength(1)
})

test('editing a copy keeps its gallery key', async () => {
  const templates = useTemplatesStore()
  const template = await templates.addFromCatalog({ key: 'bug-report', title: 'Bug', body: '' })

  await templates.update(template.id, { title: 'My bug', body: '# Mine' })

  await eventually(() => expect(templates.byId.get(template.id)?.title).toBe('My bug'))
  expect(templates.byId.get(template.id)?.catalog_key).toBe('bug-report')
})

test('a deleted copy no longer marks its key as added', async () => {
  const templates = useTemplatesStore()
  const template = await templates.addFromCatalog({ key: 'bug-report', title: 'Bug', body: '' })
  await eventually(() => expect(templates.catalogKeys.has('bug-report')).toBe(true))

  await templates.remove(template.id)

  await eventually(() => expect(templates.catalogKeys.has('bug-report')).toBe(false))
})

test('offers the gallery by default, and remembers when the user hides it', async () => {
  const templates = useTemplatesStore()
  expect(templates.showGallery).toBe(true)

  templates.showGallery = false

  const key = preferenceKey(useLibraryStore().userId, 'templates.showGallery')
  await eventually(() => expect(localStorage.getItem(key)).toBe('false'))
})

test('opens the picker on the gallery, and forgets it once closed', () => {
  const templates = useTemplatesStore()

  templates.openPicker(null, { startsOnGallery: true })
  expect(templates.pickerStartsOnGallery).toBe(true)
  templates.closePicker()

  expect(templates.pickerStartsOnGallery).toBe(false)
  templates.openPicker()
  expect(templates.pickerStartsOnGallery).toBe(false)
})
