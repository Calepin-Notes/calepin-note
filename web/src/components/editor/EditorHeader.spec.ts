import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import type { Note } from '@calepin/shared'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { stubScreen } from '@/test/media'
import { useEditorStore } from '@/stores/editor'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { testCodeMirror } from '@/test/plugins'
import { createPluginApi } from '@/plugins/api'
import EditorHeader from './EditorHeader.vue'

let notes: Note[]

beforeEach(async () => {
  const inboxId = await startLibraryWithInbox()
  const store = useNotesStore()
  const first = await store.create(inboxId)
  const second = await store.create(inboxId)
  await eventually(() => expect(store.all).toHaveLength(2))
  notes = [first, second]
})
afterEach(async () => {
  await cleanUpLibraryTest()
  vi.unstubAllGlobals()
})

const mountHeader = () => mountWithStores(EditorHeader, { note: notes[1], body: '' })

test('switches the display mode and shows which one is active', async () => {
  const wrapper = mountHeader()
  expect(wrapper.get('button[aria-label="Editor only"]').attributes('aria-pressed')).toBe('true')

  await wrapper.get('button[aria-label="Side by side (Ctrl/Cmd+P)"]').trigger('click')

  expect(useEditorStore().mode).toBe('split')
  expect(wrapper.get('button[aria-label="Side by side (Ctrl/Cmd+P)"]').attributes('aria-pressed')).toBe(
    'true'
  )
})

test('goes back to the previously opened note', async () => {
  const navigation = useNavigationStore()
  const wrapper = mountHeader()
  expect(wrapper.get('button[aria-label="Previous note"]').attributes('disabled')).toBeDefined()
  navigation.openNoteId = notes[0]?.id ?? null
  await nextTick()
  navigation.openNoteId = notes[1]?.id ?? null
  await nextTick()

  await wrapper.get('button[aria-label="Previous note"]').trigger('click')

  expect(navigation.openNoteId).toBe(notes[0]?.id)
  expect(wrapper.get('button[aria-label="Next note"]').attributes('disabled')).toBeUndefined()
})

test('toggles distraction-free mode', async () => {
  const wrapper = mountHeader()
  await wrapper.get('button[aria-label="Distraction-free mode (Ctrl/Cmd+Shift+D)"]').trigger('click')
  expect(useEditorStore().focusMode).toBe(true)
  expect(
    wrapper.get('button[aria-label="Distraction-free mode (Ctrl/Cmd+Shift+D)"]').attributes('aria-pressed')
  ).toBe('true')
})

test('changes the display options', async () => {
  const wrapper = mountHeader()
  await wrapper.get('button[aria-label="Display options"]').trigger('click')

  await wrapper.get('input[type="checkbox"]').setValue(true)
  const [width, wrap] = wrapper.findAll('[role="dialog"] select')
  await width?.setValue('narrow')
  await wrap?.setValue('prose')

  expect(useEditorStore().preferences).toMatchObject({
    lineNumbers: true,
    readingWidth: 'narrow',
    wrap: 'prose',
  })
})

test("shows a plugin's button and runs it with the text being edited", async () => {
  const run = vi.fn()
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).ui.addHeaderButton({
    id: 'stamp',
    label: 'Stamp',
    icon: 'clock',
    run,
  })
  const wrapper = mountWithStores(EditorHeader, { note: notes[1], body: 'draft text' })

  await wrapper.get('button[aria-label="Stamp"]').trigger('click')

  expect(run).toHaveBeenCalledWith(expect.objectContaining({ id: notes[1]?.id, body: 'draft text' }))
})

test("keeps the header working when a plugin's button throws", async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).ui.addHeaderButton({
    id: 'stamp',
    label: 'Stamp',
    run: () => {
      throw new Error('broken')
    },
  })
  const wrapper = mountHeader()

  await wrapper.get('button[aria-label="Stamp"]').trigger('click')
  await nextTick()

  expect(usePluginRegistryStore().notice).toEqual({ kind: 'failed', plugin: 'P' })
  vi.restoreAllMocks()
})

test('a phone keeps the preview, the outline and the actions', async () => {
  stubScreen(390)

  const wrapper = mountHeader()

  expect(wrapper.findAll('button').map((button) => button.attributes('aria-label'))).toEqual([
    'Preview',
    'Note outline',
    'Note actions (Ctrl/Cmd+J)',
  ])
})

test('the preview button of a phone shows the preview, then the editor again', async () => {
  stubScreen(390)
  const wrapper = mountHeader()
  const preview = wrapper.get('button[aria-label="Preview"]')

  await preview.trigger('click')
  expect(useEditorStore().mode).toBe('preview')
  expect(preview.attributes('aria-pressed')).toBe('true')

  await preview.trigger('click')
  expect(useEditorStore().mode).toBe('editor')
})
