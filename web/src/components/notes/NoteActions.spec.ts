import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { notesApi } from '@/api/notes'
import { nextTick } from 'vue'
import type { Note } from '@calepin/shared'
import { cleanUpLibraryTest, dialogButton, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually, storedNote } from '@/test/library'
import { stubScreen } from '@/test/media'
import type { NoteSummary } from '@/helpers/note_summary'
import { useEditorStore } from '@/stores/editor'
import { useExportsStore } from '@/stores/exports'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useSharesStore } from '@/stores/shares'
import { useTemplatesStore } from '@/stores/templates'
import { useLibraryStore } from '@/stores/library'
import { noticeOf } from '@/test/notices'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { testCodeMirror } from '@/test/plugins'
import { createPluginApi } from '@/plugins/api'
import NoteActions from './NoteActions.vue'

const downloads = vi.hoisted(() => [] as string[])
vi.mock('@/helpers/download', () => ({
  downloadBlob: (_blob: Blob, fileName: string) => downloads.push(fileName),
}))

let noteId: string

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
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

/** The note as stored, body included (what the open note panel passes). */
async function full(): Promise<Note> {
  const note = await storedNote(noteId)
  if (!note) throw new Error('note missing')
  return note
}

type Wrapper = ReturnType<typeof mountWithStores>

async function choose(wrapper: Wrapper, label: string) {
  await wrapper.get('button[aria-haspopup]').trigger('click')
  const item = wrapper.findAll('[role="menuitem"]').find((candidate) => candidate.text() === label)
  if (!item) throw new Error(`no menu item ${label}`)
  await item.trigger('click')
}

function itemLabels(wrapper: Wrapper): string[] {
  return wrapper.findAll('[role="menuitem"]').map((item) => item.text())
}

test('pins an unpinned note', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await choose(wrapper, 'Pin to the top')
  await eventually(() => expect(current().pinned).toBe(true))
})

test('unpins a pinned note', async () => {
  await useNotesStore().update(noteId, { pinned: true })
  await eventually(() => expect(current().pinned).toBe(true))
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await choose(wrapper, 'Unpin')
  await eventually(() => expect(current().pinned).toBe(false))
})

test('moves the note to the trash', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await choose(wrapper, 'Move to trash')
  await eventually(() => expect(current().trashed_at).not.toBeNull())
})

test('duplicates the note and opens the copy', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await choose(wrapper, 'Duplicate')
  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
  expect(useNavigationStore().openNoteId).not.toBe(noteId)
})

test('offers restore, the display options and delete forever for a trashed note', async () => {
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await wrapper.get('button[aria-haspopup]').trigger('click')
  expect(itemLabels(wrapper)).toEqual(['Restore', 'Display options', 'Delete forever'])
})

test('restores a trashed note', async () => {
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await choose(wrapper, 'Restore')
  await eventually(() => expect(current().trashed_at).toBeNull())
})

test('deletes a trashed note forever after confirmation', async () => {
  await useNotesStore().update(noteId, { title: 'Old plans' })
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await choose(wrapper, 'Delete forever')
  expect(wrapper.text()).toContain('“Old plans” will be permanently deleted.')
  expect(dialogButton(wrapper, 'Delete forever').classes()).toContain('bg-danger')
  await dialogButton(wrapper, 'Delete forever').trigger('click')
  await eventually(() => expect(useNotesStore().byId.has(noteId)).toBe(false))
})

test('opens when the actions shortcut is requested', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  useEditorStore().requestActions()
  await nextTick()
  await eventually(() =>
    expect(itemLabels(wrapper)).toEqual([
      'Pin to the top',
      'Duplicate',
      'Revision history',
      'Share…',
      'Save as template',
      'Export as Markdown',
      'Export as HTML',
      'Copy ID',
      'Display options',
      'Move to trash',
    ])
  )
})

test('saves the note as a template', async () => {
  await useNotesStore().update(noteId, { title: 'Weekly', body: '# Week' })
  await eventually(() => expect(current().title).toBe('Weekly'))
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await choose(wrapper, 'Save as template')

  await eventually(() =>
    expect(useTemplatesStore().all.map(({ title, body }) => ({ title, body }))).toEqual([
      { title: 'Weekly', body: '# Week' },
    ])
  )
  expect(noticeOf('template')?.text).toBe('“Weekly” is now in your templates.')
})

test('says so when the note to save as a template is gone', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await useNotesStore().trash([noteId])
  await useNotesStore().deleteForever([noteId])

  await choose(wrapper, 'Save as template')

  await eventually(() => expect(noticeOf('template')?.tone).toBe('error'))
  expect(useTemplatesStore().all).toEqual([])
})

test('opens the revision history in a dialog', async () => {
  vi.spyOn(notesApi, 'revisions').mockResolvedValue([])
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await choose(wrapper, 'Revision history')

  await eventually(() => expect(wrapper.find('[data-testid="revision-history"]').exists()).toBe(true))
  expect(wrapper.get('dialog h2').text()).toBe('Revision history')
  await eventually(() => expect(wrapper.text()).toContain('No revisions yet.'))
})

test('opens the share dialog from the menu', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await choose(wrapper, 'Share…')

  expect(useSharesStore().dialogNoteId).toBe(noteId)
  await eventually(() => expect(wrapper.find('[data-testid="share-dialog"]').exists()).toBe(true))
  expect(wrapper.get('[data-testid="share-dialog"]').text()).toContain('Anyone with the link')
})

test('opens the share dialog when the command asks for this note, not for another one', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  useSharesStore().openDialog('another-note')
  await nextTick()
  const forAnother = wrapper.find('[data-testid="share-dialog"]').exists()
  useSharesStore().openDialog(noteId)

  expect(forAnother).toBe(false)
  await eventually(() => expect(wrapper.find('[data-testid="share-dialog"]').exists()).toBe(true))
})

test('never shares a note in the trash', async () => {
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  useSharesStore().openDialog(noteId)
  await nextTick()
  await wrapper.get('button[aria-haspopup]').trigger('click')

  expect(itemLabels(wrapper)).not.toContain('Share…')
  expect(wrapper.find('[data-testid="share-dialog"]').exists()).toBe(false)
})

test('exports the note as Markdown and as HTML', async () => {
  downloads.length = 0
  await useNotesStore().update(noteId, { title: 'Plan' })
  await eventually(() => expect(current().title).toBe('Plan'))
  const wrapper = mountWithStores(NoteActions, { note: await full() })
  await choose(wrapper, 'Export as Markdown')
  await eventually(() => expect(downloads).toEqual(['Plan.md']))
  await choose(wrapper, 'Export as HTML')
  await eventually(() => expect(downloads).toEqual(['Plan.md', 'Plan.html']))
})

test('disables the export items while another export runs', async () => {
  downloads.length = 0
  useExportsStore().busy = true
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await choose(wrapper, 'Export as Markdown')

  const disabled = wrapper.findAll('[role="menuitem"][aria-disabled="true"]').map((item) => item.text())
  expect(disabled).toEqual(['Export as Markdown', 'Export as HTML'])
  expect(downloads).toEqual([])
})

test('copies the note id from its menu', async () => {
  const writeText = vi.fn(() => Promise.resolve())
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await choose(wrapper, 'Copy ID')

  expect(writeText).toHaveBeenCalledWith(noteId)
  vi.unstubAllGlobals()
})

test("runs a plugin's note action with a copy of the note", async () => {
  const run = vi.fn()
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).ui.addNoteAction({
    id: 'count',
    label: 'Count words',
    run,
  })
  const note = await full()
  const wrapper = mountWithStores(NoteActions, { note })

  await choose(wrapper, 'Count words')

  await eventually(() =>
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ id: noteId, body: note.body }))
  )
  expect(Object.isFrozen(run.mock.calls[0]?.[0])).toBe(true)
})

test('offers no plugin action for a note in the trash', async () => {
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).ui.addNoteAction({
    id: 'count',
    label: 'Count words',
    run: () => undefined,
  })
  await useNotesStore().trash([noteId])
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await wrapper.get('button[aria-haspopup]').trigger('click')

  expect(itemLabels(wrapper)).not.toContain('Count words')
})

test("saves the draft before a plugin's note action reads the note", async () => {
  const run = vi.fn()
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).ui.addNoteAction({
    id: 'count',
    label: 'Count words',
    run,
  })
  const stop = useLibraryStore().onBeforeStop(() =>
    useNotesStore().update(noteId, { body: 'typed, not saved yet' })
  )
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await choose(wrapper, 'Count words')

  await eventually(() =>
    expect(run).toHaveBeenCalledWith(expect.objectContaining({ body: 'typed, not saved yet' }))
  )
  stop()
})

test('opens the display options from the menu', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await choose(wrapper, 'Display options')

  expect(document.body.textContent).toContain('Line numbers')
})

test('a phone keeps the display actions for a note in the trash', async () => {
  stubScreen(390)
  await useNotesStore().trash([noteId])
  await eventually(() => expect(current().trashed_at).not.toBeNull())
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await wrapper.get('button[aria-haspopup]').trigger('click')

  expect(itemLabels(wrapper)).toEqual([
    'Restore',
    'Previous note',
    'Next note',
    'Side by side',
    'Distraction-free mode',
    'Display options',
    'Delete forever',
  ])
})

test('the web has no entry for the presentation nor for a window of the note', async () => {
  const wrapper = mountWithStores(NoteActions, { note: await full() })

  await wrapper.get('button[aria-haspopup]').trigger('click')

  expect(itemLabels(wrapper)).not.toContain('Present')
  expect(itemLabels(wrapper)).not.toContain('Open in a window')
})
