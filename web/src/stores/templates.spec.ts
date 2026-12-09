import { afterEach, beforeEach, expect, test } from 'vitest'
import { parseTemplate, type RenderedTemplate } from '@calepin/shared'
// Loaded first: the test library installs fake-indexeddb before Dexie is used.
import { eventually, startTestLibrary } from '@/test/library'
import { useLocalDatabase } from '@/db/session'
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
    body: '# Agenda',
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

test('reuses the notebook a template created inside the workspace when applied again', async () => {
  const notebooks = useNotebooksStore()
  const templates = useTemplatesStore()
  const scope = new Set([inboxId])
  const first = await templates.createNote(rendered({ notebook: ['Projects', 'Reviews'] }), inboxId, scope)
  await eventually(() => expect(notebooks.byId.get(first.notebook_id)?.name).toBe('Reviews'))
  const created = useLibraryStore().notebooks.map((notebook) => notebook.id)

  const second = await templates.createNote(
    rendered({ notebook: ['Projects', 'Reviews'] }),
    inboxId,
    new Set([...scope, ...created])
  )

  expect(second.notebook_id).toBe(first.notebook_id)
  expect(useLibraryStore().notebooks.filter((notebook) => notebook.name === 'Reviews')).toHaveLength(1)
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

test('saves a note whose body starts with a rule so the template gives back the same body', async () => {
  const notes = useNotesStore()
  const body = '---\nstatus: active\n---\nText'
  const note = await notes.create(inboxId)
  await notes.update(note.id, { title: 'Rules', body })

  const template = await useTemplatesStore().createFromNote(note.id, 'Untitled')

  expect(parseTemplate(template?.body ?? '')).toMatchObject({ fields: { status: null }, body })
})
