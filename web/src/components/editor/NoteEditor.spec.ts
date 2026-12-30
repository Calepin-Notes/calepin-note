import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { fetchUrlTitle } from '@/api/url_title'
import { defaultEditorPreferences, type EditorPreferences } from '@/helpers/editor_preferences'
import { useAttachmentsStore } from '@/stores/attachments'
import { useEditorStore } from '@/stores/editor'
import { stubScreen } from '@/test/media'
import { testI18n } from '@/test/i18n'
import NoteEditor from './NoteEditor.vue'

vi.mock('@/api/url_title', () => ({ fetchUrlTitle: vi.fn() }))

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

function pasteText(editor: VueWrapper, text: string): void {
  const event = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clipboardData', {
    value: { files: [], types: ['text/plain'], getData: () => text },
  })
  editor.get('.cm-content').element.dispatchEvent(event)
}

function mountWith(preferences: EditorPreferences): VueWrapper {
  wrapper = mount(NoteEditor, {
    props: { noteId: 'n1', body: '', preferences },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  return wrapper
}

test('a web address pasted in the editor becomes a link titled by the server', async () => {
  vi.mocked(fetchUrlTitle).mockReset().mockResolvedValue('Example Domain')
  const editor = mountEditor('')

  pasteText(editor, 'https://example.test/')

  expect(fetchUrlTitle).toHaveBeenCalledExactlyOnceWith('https://example.test/')
  expect(editor.emitted('change')?.[0]?.[0]).toBe('https://example.test/')
  expect(editor.get('[data-testid="url-paste"]').attributes('aria-label')).toBe('Link format (Alt+F10)')
  await vi.waitFor(() =>
    expect(editor.emitted('change')?.at(-1)?.[0]).toBe('[Example Domain](https://example.test/)')
  )
})

test('with the title lookup turned off, a pasted address stays as it is and nothing is sent', async () => {
  vi.mocked(fetchUrlTitle).mockReset().mockResolvedValue('Example Domain')
  const editor = mountWith({ ...defaultEditorPreferences, fetchUrlTitles: false })

  pasteText(editor, 'https://example.test/')
  await flushPromises()

  expect(fetchUrlTitle).not.toHaveBeenCalled()
  expect(editor.emitted('change')?.at(-1)?.[0]).toBe('https://example.test/')
  expect(editor.find('[data-testid="url-paste"]').exists()).toBe(false)
})

test('turning the title lookup off applies to the open editor', async () => {
  vi.mocked(fetchUrlTitle).mockReset().mockResolvedValue('Example Domain')
  const editor = mountWith(defaultEditorPreferences)

  await editor.setProps({ preferences: { ...defaultEditorPreferences, fetchUrlTitles: false } })
  pasteText(editor, 'https://example.test/')
  await flushPromises()

  expect(fetchUrlTitle).not.toHaveBeenCalled()
})

test('room is kept under the text for the edit bar while it shows', async () => {
  stubScreen(390, { coarse: true })
  const editor = mountEditor('text')
  const host = () => (editor.get('.cm-editor').element.parentElement as HTMLElement).style.paddingBottom
  expect(host()).toBe('')

  await focusEditor(editor)

  expect(host()).toBe('56px')
})

test('runs the commands chosen in the palette while it is on screen', async () => {
  const editor = mountEditor('word')
  await flushPromises()

  useEditorStore().commandTarget?.run('format.bold')
  expect(editor.emitted('change')?.at(-1)?.[0]).toBe('****word')

  editor.unmount()
  expect(useEditorStore().commandTarget).toBeNull()
})

test('offers the palette no command on a read-only note, until it can be edited', async () => {
  const editor = mountEditor('word', true)
  await flushPromises()
  expect(useEditorStore().commandTarget).toBeNull()

  await editor.setProps({ readOnly: false })
  expect(useEditorStore().commandTarget).not.toBeNull()
})

test('offers the assistant to the palette only when it is on', async () => {
  mountEditor('word')
  await flushPromises()
  expect(useEditorStore().commandTarget?.canRun('assistant.edit')).toBe(false)
  expect(useEditorStore().commandTarget?.canRun('lines.sort')).toBe(true)
})
