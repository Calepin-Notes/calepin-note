import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, startLibraryWithInbox, withSetup } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import { useTemplatesStore } from '@/stores/templates'
import { useNoteTemplates, type ApplyTemplateResult } from './useNoteTemplates'

const source =
  '---\ntitle: "Meeting {{date:YYYY-MM-DD}}"\ntags: [meeting]\n---\n<!-- agent: hidden -->\n# {{title}}'

let inboxId: string

const appliedNoteId = (result: ApplyTemplateResult) => (result.status === 'applied' ? result.noteId : null)

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  vi.useFakeTimers({ now: new Date(2026, 11, 8, 9, 30), toFake: ['Date'] })
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  await cleanUpLibraryTest()
})

async function storedTemplate(body = source): Promise<string> {
  const template = await useTemplatesStore().create('Meeting', body)
  await eventually(() => expect(useTemplatesStore().byId.has(template.id)).toBe(true))
  return template.id
}

test('renders a template with the current date in the app locale', async () => {
  const id = await storedTemplate('{{date}}')
  const { result } = withSetup(useNoteTemplates)

  const template = useTemplatesStore().byId.get(id)

  expect(template && result.render(template).body).toBe('Dec 8, 2026')
})

test('creates a note in the viewed notebook, opens it and closes the picker', async () => {
  const work = await useNotebooksStore().create({ name: 'Work', parentId: null })
  await eventually(() => expect(useNotebooksStore().byId.has(work.id)).toBe(true))
  const navigation = useNavigationStore()
  navigation.show({ kind: 'notebook', id: work.id })
  const id = await storedTemplate()
  const templates = useTemplatesStore()
  templates.openPicker()
  const { result } = withSetup(useNoteTemplates)

  const noteId = appliedNoteId(await result.applyTemplate(id))

  expect(navigation.openNoteId).toBe(noteId)
  expect(templates.pickerOpen).toBe(false)
  await eventually(() =>
    expect(useNotesStore().byId.get(noteId ?? '')).toMatchObject({
      title: 'Meeting 2026-12-08',
      excerpt: 'Meeting 2026-12-08',
      notebook_id: work.id,
    })
  )
  await eventually(() =>
    expect(
      useTagsStore()
        .tagsOf(noteId ?? '')
        .map((tag) => tag.name)
    ).toEqual(['meeting'])
  )
})

test('fills the empty note the picker was opened for', async () => {
  const note = await useNotesStore().create(inboxId)
  const id = await storedTemplate()
  useTemplatesStore().openPicker(note.id)
  const { result } = withSetup(useNoteTemplates)

  expect(await result.applyTemplate(id)).toEqual({ status: 'applied', noteId: note.id })

  await eventually(() => expect(useNotesStore().byId.get(note.id)?.title).toBe('Meeting 2026-12-08'))
  expect(useNotesStore().all).toHaveLength(1)
})

test('creates a new note when the empty note got content meanwhile', async () => {
  const note = await useNotesStore().create(inboxId, { title: 'Typed meanwhile' })
  const id = await storedTemplate()
  const templates = useTemplatesStore()
  templates.openPicker(note.id)
  const { result } = withSetup(useNoteTemplates)

  const noteId = appliedNoteId(await result.applyTemplate(id))

  expect(noteId).not.toBeNull()
  expect(noteId).not.toBe(note.id)
  expect(useNavigationStore().openNoteId).toBe(noteId)
  expect(templates.pickerOpen).toBe(false)
  await eventually(() => expect(useNotesStore().byId.get(noteId ?? '')?.title).toBe('Meeting 2026-12-08'))
  expect(useNotesStore().byId.get(note.id)?.title).toBe('Typed meanwhile')
})

test('keeps a new note in the workspace when the template names a notebook outside it', async () => {
  const notebooks = useNotebooksStore()
  const work = await notebooks.create({ name: 'Work', parentId: null })
  await notebooks.create({ name: 'Elsewhere', parentId: null })
  await eventually(() => expect(notebooks.byId.has(work.id)).toBe(true))
  const navigation = useNavigationStore()
  navigation.enterWorkspace(work.id)
  const id = await storedTemplate('---\nnotebook: Elsewhere\n---\nBody')
  useTemplatesStore().openPicker()
  const { result } = withSetup(useNoteTemplates)

  const noteId = appliedNoteId(await result.applyTemplate(id))

  await eventually(() => expect(useNotesStore().byId.get(noteId ?? '')?.notebook_id).toBe(work.id))
})

test('does nothing for a template that is gone', async () => {
  const { result } = withSetup(useNoteTemplates)

  expect(await result.applyTemplate('missing')).toEqual({ status: 'templateMissing' })
  expect(useNotesStore().all).toEqual([])
})

test('keeps the picker open when there is no notebook to create the note in', async () => {
  // A library without any notebook (not even the default one).
  await useLibraryStore().stop()
  await startTestLibrary()
  expect(useNavigationStore().restoreNotebook).toBeNull()
  const id = await storedTemplate()
  const templates = useTemplatesStore()
  templates.openPicker()
  const { result } = withSetup(useNoteTemplates)

  expect(await result.applyTemplate(id)).toEqual({ status: 'noNotebook' })

  expect(templates.pickerOpen).toBe(true)
  expect(useNotesStore().all).toEqual([])
})

test('writes nothing when the account changes while the draft is saved', async () => {
  const note = await useNotesStore().create(inboxId)
  const id = await storedTemplate()
  useTemplatesStore().openPicker(note.id)
  const library = useLibraryStore()
  vi.spyOn(library, 'flushPending').mockImplementation(async () => {
    library.userId = 'another-account'
  })
  const fillNote = vi.spyOn(useTemplatesStore(), 'fillNote')
  const createNote = vi.spyOn(useTemplatesStore(), 'createNote')
  const { result } = withSetup(useNoteTemplates)

  expect(await result.applyTemplate(id)).toEqual({ status: 'cancelled' })

  expect(fillNote).not.toHaveBeenCalled()
  expect(createNote).not.toHaveBeenCalled()
  expect(useNavigationStore().openNoteId).not.toBe(note.id)
})

test('creates no fallback note when the account changes while the empty note is checked', async () => {
  const note = await useNotesStore().create(inboxId, { title: 'Typed meanwhile' })
  const id = await storedTemplate()
  const templates = useTemplatesStore()
  templates.openPicker(note.id)
  const library = useLibraryStore()
  vi.spyOn(templates, 'fillNote').mockImplementation(async () => {
    library.userId = 'another-account'
    return false
  })
  const createNote = vi.spyOn(templates, 'createNote')
  const { result } = withSetup(useNoteTemplates)

  expect(await result.applyTemplate(id)).toEqual({ status: 'cancelled' })

  expect(createNote).not.toHaveBeenCalled()
})

test('saves a note as a template named after it', async () => {
  const note = await useNotesStore().create(inboxId)
  const { result } = withSetup(useNoteTemplates)

  const template = await result.saveNoteAsTemplate(note.id)

  expect(template?.title).toBe('Untitled')
})
