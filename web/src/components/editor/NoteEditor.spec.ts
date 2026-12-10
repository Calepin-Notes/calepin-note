import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { defaultEditorPreferences } from '@/helpers/editor_preferences'
import { useAttachmentsStore } from '@/stores/attachments'
import { stubScreen } from '@/test/media'
import { testI18n } from '@/test/i18n'
import NoteEditor from './NoteEditor.vue'

let wrapper: VueWrapper | null = null

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.unstubAllGlobals()
})

function mountEditor(body: string, readOnly = false): VueWrapper {
  wrapper = mount(NoteEditor, {
    props: { noteId: 'n1', body, readOnly, preferences: defaultEditorPreferences },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  return wrapper
}

async function focusEditor(editor: VueWrapper): Promise<void> {
  await editor.get('[data-testid="note-editor"]').trigger('focusin')
  await flushPromises()
}

test('a phone shows the edit bar while the editor has the focus', async () => {
  stubScreen(390, { coarse: true })
  const editor = mountEditor('text')
  expect(editor.find('[data-testid="keyboard-edit-bar"]').exists()).toBe(false)

  await focusEditor(editor)

  expect(editor.find('[data-testid="keyboard-edit-bar"]').exists()).toBe(true)
})

test('the edit bar applies its command to the note', async () => {
  stubScreen(390, { coarse: true })
  const editor = mountEditor('word')
  await focusEditor(editor)

  await editor.get('button[aria-label="Bold"]').trigger('click')

  expect(editor.emitted('change')?.at(-1)?.[0]).toBe('****word')
})

test('a read-only note has no edit bar', async () => {
  stubScreen(390, { coarse: true })
  const editor = mountEditor('text', true)

  await focusEditor(editor)

  expect(editor.find('[data-testid="keyboard-edit-bar"]').exists()).toBe(false)
})

test('a desktop keeps its floating toolbars and has no edit bar', async () => {
  stubScreen(1280)
  const editor = mountEditor('text')

  await focusEditor(editor)

  expect(editor.find('[data-testid="keyboard-edit-bar"]').exists()).toBe(false)
})

test('an image pasted in the editor is stored for the open note and referenced in the body', async () => {
  const addImages = vi.spyOn(useAttachmentsStore(), 'addImages').mockResolvedValue(['![cat](attachment:1)'])
  const editor = mountEditor('')
  const file = new File(['x'], 'cat.png', { type: 'image/png' })
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', { value: { files: [file], getData: () => '' } })

  editor.get('.cm-content').element.dispatchEvent(event)

  expect(addImages).toHaveBeenCalledWith('n1', [file])
  await vi.waitFor(() => expect(editor.emitted('change')?.at(-1)?.[0]).toBe('![cat](attachment:1)'))
})
