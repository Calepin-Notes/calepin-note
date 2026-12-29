// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { EditorView } from '@codemirror/view'
import {
  cleanUpLibraryTest,
  conflictFixture,
  mountWithStores,
  startLibraryWithInbox,
  withSetup,
} from '@/test/components'
import { useNoteActions } from '@/composables/useNoteActions'
import { useLocalDatabase } from '@/db/session'
import { eventually, storedNote } from '@/test/library'
import { stubScreen } from '@/test/media'
import type { NoteSummary } from '@/helpers/note_summary'
import { useEditorStore } from '@/stores/editor'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useSyncStore } from '@/stores/sync'
import { useTemplatesStore } from '@/stores/templates'
import { loadMath } from '@/markdown/math'
import NotePanel from './NotePanel.vue'
// The panes the panel loads on demand, loaded here before the first test: it
// would pay for them within its own waits on a busy machine (issue #406).
import '@/components/editor/NoteEditor.vue'
import '@/components/preview/NotePreview.vue'

await loadMath()

let inboxId: string
let noteId: string

beforeEach(async () => {
  // jsdom has no `matchMedia`, which would read as a phone.
  stubScreen(1280)
  inboxId = await startLibraryWithInbox()
  noteId = (await useNotesStore().create(inboxId)).id
  await eventually(() => expect(useNotesStore().byId.has(noteId)).toBe(true))
})
afterEach(async () => {
  await cleanUpLibraryTest()
  vi.unstubAllGlobals()
})

function current(): NoteSummary {
  const note = useNotesStore().byId.get(noteId)
  if (!note) throw new Error('note missing')
  return note
}

/** Stored body of the note (the live list holds summaries). */
async function storedBody(id = noteId): Promise<string | undefined> {
  return (await storedNote(id))?.body
}

function titleInput(wrapper: ReturnType<typeof mountWithStores>) {
  return wrapper.get<HTMLInputElement>('input[placeholder="Untitled"]')
}

function editorView(wrapper: ReturnType<typeof mountWithStores>): EditorView {
  const view = EditorView.findFromDOM(wrapper.get('.cm-editor').element as HTMLElement)
  if (!view) throw new Error('no editor')
  return view
}

async function chooseDuplicate(wrapper: ReturnType<typeof mountWithStores>): Promise<void> {
  await wrapper.get('button[aria-label="Note actions"]').trigger('click')
  const item = wrapper.findAll('[role="menuitem"]').find((candidate) => candidate.text() === 'Duplicate')
  await item?.trigger('click')
}

/** Opens the note and waits until it is shown (`ready`: the editor, by default). */
async function openNote(ready = '.cm-editor') {
  useNavigationStore().openNoteId = noteId
  const wrapper = mountWithStores(NotePanel)
  await eventually(() => expect(wrapper.find(ready).exists()).toBe(true))
  return wrapper
}

test('shows an empty state without an open note', () => {
  const wrapper = mountWithStores(NotePanel)

  expect(wrapper.text()).toContain('No note is open.')
  expect(wrapper.find('[data-testid="note-panel"]').exists()).toBe(false)
})

test('shows an empty state when the open note does not exist', () => {
  useNavigationStore().openNoteId = 'missing'

  const wrapper = mountWithStores(NotePanel)

  expect(wrapper.find('[data-testid="note-panel"]').exists()).toBe(false)
})

test('shows the open note', async () => {
  await useNotesStore().update(noteId, { title: 'Plan', body: 'Steps' })
  await eventually(() => expect(current().title).toBe('Plan'))

  const wrapper = await openNote()

  expect(titleInput(wrapper).element.value).toBe('Plan')
  expect(editorView(wrapper).state.doc.toString()).toBe('Steps')
})

test('saves the typed title after a pause', async () => {
  const wrapper = await openNote()

  await titleInput(wrapper).setValue('Shopping')

  expect(current().title).toBe('')
  await eventually(() => expect(current().title).toBe('Shopping'))
})

test('saves the typed body after a pause', async () => {
  const wrapper = await openNote()

  const view = editorView(wrapper)
  view.dispatch({ changes: { from: 0, insert: 'Milk' }, userEvent: 'input.type' })

  await eventually(async () => expect(await storedBody()).toBe('Milk'))
})

test('moves the note with the searchable notebook menu', async () => {
  const work = await useNotebooksStore().create({ name: 'Work', parentId: null })
  const wrapper = await openNote()
  await wrapper.get('button[aria-haspopup="listbox"]').trigger('click')
  await wrapper.get('input[aria-autocomplete="list"]').setValue('wrk')
  await eventually(() => expect(wrapper.findAll('[role="listbox"] [role="option"]')).toHaveLength(1))

  await wrapper.get('[role="listbox"] [role="option"]').trigger('mousedown')

  await eventually(() => expect(current().notebook_id).toBe(work.id))
})

test('changes the status with the status select', async () => {
  const wrapper = await openNote()

  await wrapper.get('select').setValue('on_hold')

  await eventually(() => expect(current().status).toBe('on_hold'))
})

test('is read-only when the note is in the trash', async () => {
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())

  const wrapper = await openNote()

  expect(titleInput(wrapper).attributes('readonly')).toBeDefined()
  expect(editorView(wrapper).state.readOnly).toBe(true)
  expect(wrapper.get('.cm-content').attributes('contenteditable')).toBe('false')
  expect(wrapper.find('[role="combobox"]').exists()).toBe(false)
  expect(wrapper.get('select').attributes('disabled')).toBe('')
  expect(wrapper.get('button[aria-haspopup="listbox"]').attributes('disabled')).toBe('')
  expect(wrapper.text()).toContain('In the trash since')
})

test('focuses the title of a blank note once opened', async () => {
  const wrapper = mountWithStores(NotePanel)

  useNavigationStore().openNoteId = noteId

  await eventually(() => expect(document.activeElement).toBe(titleInput(wrapper).element))
})

test('takes no typing while another note opens, until it is shown', async () => {
  await useNotesStore().update(noteId, { title: 'Previous' })
  const wrapper = await openNote()
  await eventually(() => expect(titleInput(wrapper).element.value).toBe('Previous'))
  const next = await useNotesStore().create(inboxId)

  useNavigationStore().open(next.id)
  await wrapper.vm.$nextTick()

  expect(titleInput(wrapper).element.value).toBe('Previous')
  expect(titleInput(wrapper).element.readOnly).toBe(true)
  expect(editorView(wrapper).state.readOnly).toBe(true)
  await eventually(() => expect(titleInput(wrapper).element.value).toBe(''))
  expect(titleInput(wrapper).element.readOnly).toBe(false)
  expect(editorView(wrapper).state.readOnly).toBe(false)
})

test('a title typed right after "New note" goes to the new note, not to the previous one', async () => {
  await useNotesStore().update(noteId, { title: 'Previous' })
  const wrapper = await openNote()
  await eventually(() => expect(titleInput(wrapper).element.value).toBe('Previous'))
  const { result: actions } = withSetup(useNoteActions)

  // Typed before the new note is written on the device (issue #409).
  const created = actions.createNote()
  await wrapper.vm.$nextTick()
  const shown = titleInput(wrapper).element.value
  await titleInput(wrapper).setValue('Typed at once')
  await created

  expect(shown).toBe('')
  await eventually(() =>
    expect(
      useNotesStore()
        .all.map((note) => note.title)
        .toSorted()
    ).toEqual(['Previous', 'Typed at once'])
  )
  expect(titleInput(wrapper).element.value).toBe('Typed at once')
})

test('shows the preview instead of the editor in preview mode', async () => {
  await useNotesStore().update(noteId, { body: '# Heading' })
  await eventually(async () => expect(await storedBody()).toBe('# Heading'))
  const wrapper = await openNote()

  await wrapper.get('button[aria-label="Preview only"]').trigger('click')

  expect(wrapper.find('.cm-editor').exists()).toBe(false)
  await eventually(() => expect(wrapper.get('.markdown-preview h1').text()).toBe('Heading'))
})

test('checks a task from the preview', async () => {
  await useNotesStore().update(noteId, { body: '- [ ] milk' })
  await eventually(async () => expect(await storedBody()).toBe('- [ ] milk'))
  const wrapper = await openNote()
  await wrapper.get('button[aria-label="Side by side"]').trigger('click')

  await eventually(() => expect(wrapper.find('.markdown-preview input[type="checkbox"]').exists()).toBe(true))
  await wrapper.get('.markdown-preview input[type="checkbox"]').trigger('click')

  await eventually(async () => expect(await storedBody()).toBe('- [x] milk'))
  expect(editorView(wrapper).state.doc.toString()).toBe('- [x] milk')
})

test('shows the conflict banner on a conflict copy only', async () => {
  const wrapper = await openNote()
  expect(wrapper.find('[data-testid="conflict-banner"]').exists()).toBe(false)

  useSyncStore().conflicts = [conflictFixture(noteId)]

  await eventually(() => expect(wrapper.find('[data-testid="conflict-banner"]').exists()).toBe(true))
})

test('shows the shared badge while the note has an active public link', async () => {
  const wrapper = await openNote()
  const before = wrapper.find('[data-testid="shared-badge"]').exists()
  const share = {
    id: 's1',
    user_id: current().user_id,
    revision: 1,
    sync_seq: 1,
    created_at: '2026-12-10T10:00:00.000Z',
    updated_at: '2026-12-10T10:00:00.000Z',
    deleted_at: null,
    note_id: noteId,
    public_slug: 'AAAAAAAAAAAAAAAAAAAAAA',
    revoked_at: null,
  }

  await useLocalDatabase().shared_notes.put(share)
  await eventually(() => expect(wrapper.find('[data-testid="shared-badge"]').exists()).toBe(true))
  await useLocalDatabase().shared_notes.put({ ...share, revoked_at: '2026-12-10T11:00:00.000Z' })

  await eventually(() => expect(wrapper.find('[data-testid="shared-badge"]').exists()).toBe(false))
  expect(before).toBe(false)
})

test('takes a server version that replaced the note and does not save the stale draft over it', async () => {
  await useNotesStore().update(noteId, { body: 'line' })
  await eventually(async () => expect(await storedBody()).toBe('line'))
  const wrapper = await openNote()

  editorView(wrapper).dispatch({ changes: { from: 0, to: 4, insert: 'my line' }, userEvent: 'input.type' })
  // A pull (or a conflict, or a restore) replaces the note before the typing pause ends.
  await useLocalDatabase().notes.update(noteId, { revision: 7, body: 'their line' })

  await eventually(() => expect(editorView(wrapper).state.doc.toString()).toBe('their line'))
  await new Promise((resolve) => setTimeout(resolve, 600))
  expect(await storedBody()).toBe('their line')
})

test('duplicating right after typing copies the last edits', async () => {
  const wrapper = await openNote()
  editorView(wrapper).dispatch({ changes: { from: 0, insert: 'Milk' }, userEvent: 'input.type' })
  expect(await storedBody()).toBe('')

  await chooseDuplicate(wrapper)

  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
  const copyId = useNavigationStore().openNoteId
  expect(copyId).not.toBe(noteId)
  expect(await storedBody(copyId ?? '')).toBe('Milk')
})

test('duplicating right after typing the title names the copy after it', async () => {
  const wrapper = await openNote()
  await titleInput(wrapper).setValue('Plan')

  await chooseDuplicate(wrapper)

  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
  const copyId = useNavigationStore().openNoteId
  expect(useNotesStore().byId.get(copyId ?? '')?.title).toBe('Plan (copy)')
})

test('limits the title length and tells when the draft is saved', async () => {
  const wrapper = await openNote()
  await eventually(() => expect(wrapper.find('[data-testid="note-panel"]').exists()).toBe(true))

  expect(titleInput(wrapper).attributes('maxlength')).toBe('1000')
  expect(wrapper.get('[data-testid="note-panel"]').attributes('data-saved')).toBe('true')
  await titleInput(wrapper).setValue('Typed')
  expect(wrapper.get('[data-testid="note-panel"]').attributes('data-saved')).toBe('false')

  await eventually(() =>
    expect(wrapper.get('[data-testid="note-panel"]').attributes('data-saved')).toBe('true')
  )
  await eventually(() => expect(current().title).toBe('Typed'))
})

test('offers a template on an empty note until something is typed', async () => {
  const wrapper = await openNote()
  await eventually(() => expect(wrapper.find('[data-testid="empty-note-template"]').exists()).toBe(true))

  await wrapper.get('[data-testid="empty-note-template"]').trigger('click')
  expect(useTemplatesStore().pickerNoteId).toBe(noteId)
  await titleInput(wrapper).setValue('Typed')

  expect(wrapper.find('[data-testid="empty-note-template"]').exists()).toBe(false)
})

test('a phone folds the fields into the details and leaves the date to them', async () => {
  stubScreen(390)
  const wrapper = await openNote()

  expect(wrapper.find('[data-testid="note-details"]').exists()).toBe(true)
  expect(wrapper.find('select').exists()).toBe(false)
  expect(wrapper.text()).not.toContain('Modified')
})

test('a phone still tells that the note is in the trash', async () => {
  stubScreen(390)
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())
  const wrapper = await openNote()

  expect(wrapper.text()).toContain('In the trash since')
})

test('the title and the fields follow the reading width and the split mode of the text', async () => {
  const wrapper = await openNote()
  const heading = wrapper.get('[data-testid="note-heading"]')
  expect(heading.classes()).toContain('reading-medium')
  expect(heading.classes()).not.toContain('reading-split')

  useEditorStore().setPreference('readingWidth', 'narrow')
  useEditorStore().setMode('split')
  await wrapper.vm.$nextTick()

  expect(heading.classes()).toContain('reading-narrow')
  expect(heading.classes()).toContain('reading-split')
})
