import { afterEach, beforeEach, expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useEditorStore } from '@/stores/editor'
import { useNavigationStore } from '@/stores/navigation'
import { useEditorShortcuts } from './useEditorShortcuts'

let wrapper: VueWrapper

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  wrapper = mount(defineComponent({ setup: () => (useEditorShortcuts(), () => h('div')) }))
})
afterEach(() => wrapper.unmount())

function press(key: string, options: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, ctrlKey: true, cancelable: true, ...options })
  window.dispatchEvent(event)
  return event
}

test('toggles preview and side by side when a note is open', () => {
  const editor = useEditorStore()
  useNavigationStore().openNoteId = 'n1'
  expect(press('e').defaultPrevented).toBe(true)
  expect(editor.mode).toBe('preview')
  press('p')
  expect(editor.mode).toBe('split')
})

test('leaves Ctrl/Cmd+P to the browser without an open note', () => {
  const event = press('p')
  expect(event.defaultPrevented).toBe(false)
  expect(useEditorStore().mode).toBe('editor')
})

test('toggles distraction-free mode with Ctrl/Cmd+Shift+D when a note is open', () => {
  useNavigationStore().openNoteId = 'n1'
  press('D', { shiftKey: true })
  expect(useEditorStore().focusMode).toBe(true)
})

test('does not enter distraction-free mode without an open note', () => {
  press('D', { shiftKey: true })
  expect(useEditorStore().focusMode).toBe(false)
})

test('does nothing behind an open dialog', () => {
  useNavigationStore().openNoteId = 'n1'
  const dialog = document.createElement('dialog')
  dialog.setAttribute('open', '')
  document.body.append(dialog)

  press('e')

  expect(useEditorStore().mode).toBe('editor')
  dialog.remove()
})

test('asks for the actions menu with Ctrl/Cmd+J', () => {
  useNavigationStore().openNoteId = 'n1'
  press('j', { metaKey: true, ctrlKey: false })
  expect(useEditorStore().actionsRequest).toBe(1)
})

test('still works when the editor already handled the key', () => {
  useNavigationStore().openNoteId = 'n1'
  const handledByEditor = (event: Event) => event.preventDefault()
  window.addEventListener('keydown', handledByEditor, { capture: true })

  press('D', { shiftKey: true })

  expect(useEditorStore().focusMode).toBe(true)
  window.removeEventListener('keydown', handledByEditor, { capture: true })
})
