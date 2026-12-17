import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { testPlugins } from '@/test/components'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useNavigationStore } from '@/stores/navigation'
import { usePaletteStore } from '@/stores/palette'
import { useShortcutsStore } from '@/stores/shortcuts'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { testCodeMirror } from '@/test/plugins'
import { createPluginApi } from '@/plugins/api'
import { useKeyboardShortcuts } from './useKeyboardShortcuts'

let wrapper: VueWrapper

function mountShortcuts(only: readonly string[] | null = null): VueWrapper {
  return mount(defineComponent({ setup: () => (useKeyboardShortcuts(only), () => h('div')) }), {
    global: { plugins: testPlugins() },
  })
}

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
  wrapper = mountShortcuts()
})
afterEach(() => {
  wrapper.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

/** Mounts the shortcuts again as on a Mac (the platform is read once, at setup). */
function onApplePlatform(): void {
  wrapper.unmount()
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)')
  wrapper = mountShortcuts()
}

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
  press('j')
  expect(useEditorStore().actionsRequest).toBe(1)
})

test('runs mod shortcuts with Cmd on Apple platforms', () => {
  onApplePlatform()
  useNavigationStore().openNoteId = 'n1'
  press('j', { metaKey: true, ctrlKey: false })
  expect(useEditorStore().actionsRequest).toBe(1)
})

test('leaves Ctrl+E and Ctrl+K to the text field on Apple platforms', () => {
  onApplePlatform()
  useNavigationStore().openNoteId = 'n1'

  const toggle = press('e')
  const palette = press('k')

  expect(toggle.defaultPrevented).toBe(false)
  expect(palette.defaultPrevented).toBe(false)
  expect(useEditorStore().mode).toBe('editor')
  expect(usePaletteStore().open).toBe(false)
})

test('leaves Windows/Super key chords to the system', () => {
  expect(press('k', { metaKey: true, ctrlKey: false }).defaultPrevented).toBe(false)
  expect(usePaletteStore().open).toBe(false)
})

test('ignores key presses of an input method composition', () => {
  const composing = press('k', { isComposing: true })
  const legacy = press('k', { keyCode: 229 })
  expect(composing.defaultPrevented).toBe(false)
  expect(legacy.defaultPrevented).toBe(false)
  expect(usePaletteStore().open).toBe(false)
})

test('runs a held shortcut once, swallowing its repeats', () => {
  useNavigationStore().openNoteId = 'n1'
  press('e')
  const repeat = press('e', { repeat: true })
  expect(repeat.defaultPrevented).toBe(true)
  expect(useEditorStore().mode).toBe('preview')
})

test('leaves the repeats of unbound keys alone', () => {
  expect(press('z', { repeat: true }).defaultPrevented).toBe(false)
})

test('ignores sequences without Ctrl/Cmd while a popover is open, not Ctrl/Cmd shortcuts', () => {
  useNavigationStore().show({ kind: 'trash' })
  const popover = document.createElement('div')
  popover.setAttribute('role', 'dialog')
  document.body.append(popover)

  press('g', { ctrlKey: false })
  press('a', { ctrlKey: false })
  press('k')

  expect(useNavigationStore().view).toEqual({ kind: 'trash' })
  expect(usePaletteStore().open).toBe(true)
  popover.remove()
})

test('still works when the editor already handled the key', () => {
  useNavigationStore().openNoteId = 'n1'
  const handledByEditor = (event: Event) => event.preventDefault()
  window.addEventListener('keydown', handledByEditor, { capture: true })

  press('D', { shiftKey: true })

  expect(useEditorStore().focusMode).toBe(true)
  window.removeEventListener('keydown', handledByEditor, { capture: true })
})

test('opens the command palette with Ctrl/Cmd+K, even while typing', () => {
  const input = document.createElement('input')
  document.body.append(input)
  const event = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, cancelable: true })

  input.dispatchEvent(event)

  expect(event.defaultPrevented).toBe(true)
  expect(usePaletteStore().open).toBe(true)
  input.remove()
})

test('runs a two-key sequence pressed within the delay', () => {
  useNavigationStore().show({ kind: 'trash' })
  press('g', { ctrlKey: false })
  press('a', { ctrlKey: false })
  expect(useNavigationStore().view).toEqual({ kind: 'all' })
})

test('forgets a sequence after the delay', () => {
  vi.useFakeTimers()
  useNavigationStore().show({ kind: 'trash' })
  press('g', { ctrlKey: false })
  vi.advanceTimersByTime(1500)
  press('a', { ctrlKey: false })
  expect(useNavigationStore().view).toEqual({ kind: 'trash' })
})

test('ignores sequences without Ctrl/Cmd while typing in a field', () => {
  useNavigationStore().show({ kind: 'trash' })
  const input = document.createElement('input')
  document.body.append(input)
  const type = (key: string) => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))

  type('g')
  type('a')

  expect(useNavigationStore().view).toEqual({ kind: 'trash' })
  input.remove()
})

test('uses the bindings the user chose instead of the defaults', () => {
  useShortcutsStore().setBindings('layout.toggleSidebar', ['mod+shift+y'])

  expect(press('\\').defaultPrevented).toBe(false)
  press('Y', { shiftKey: true })

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(true)
})

test("leaves a disabled command's keys alone", () => {
  useNavigationStore().openNoteId = 'n1'
  useShortcutsStore().disable('editor.togglePreview')

  expect(press('e').defaultPrevented).toBe(false)
  expect(useEditorStore().mode).toBe('editor')
})

test('restricted to some commands, leaves the keys of the others alone', () => {
  wrapper.unmount()
  wrapper = mountShortcuts(['palette.open'])
  useNavigationStore().openNoteId = 'n1'

  const toggle = press('e')
  const palette = press('k')

  expect(toggle.defaultPrevented).toBe(false)
  expect(useEditorStore().mode).toBe('editor')
  expect(palette.defaultPrevented).toBe(true)
  expect(usePaletteStore().open).toBe(true)
})

test('runs a plugin command registered after the mount from its binding', () => {
  const run = vi.fn()
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).commands.register({
    id: 'go',
    label: 'Go',
    bindings: ['mod+alt+g'],
    run,
  })

  const event = press('g', { altKey: true })

  expect(event.defaultPrevented).toBe(true)
  expect(run).toHaveBeenCalledTimes(1)
})

test("follows the user's own binding of a plugin command", () => {
  const run = vi.fn()
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).commands.register({
    id: 'go',
    label: 'Go',
    bindings: ['mod+alt+g'],
    run,
  })
  useShortcutsStore().setBindings('plugin.p.go', ['mod+alt+j'])

  press('g', { altKey: true })
  press('j', { altKey: true })

  expect(run).toHaveBeenCalledTimes(1)
})

test("keeps the app's shortcut when a plugin command asks for the same key", () => {
  const run = vi.fn()
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).commands.register({
    id: 'go',
    label: 'Go',
    bindings: ['mod+k'],
    run,
  })

  press('k')

  expect(run).not.toHaveBeenCalled()
  expect(usePaletteStore().open).toBe(true)
})

test('keeps the plugin commands in a window restricted to some commands', () => {
  wrapper.unmount()
  wrapper = mountShortcuts(['note.newWindow'])
  const run = vi.fn()
  createPluginApi(
    { id: 'p', name: 'P', version: '1' },
    usePluginRegistryStore().host,
    testCodeMirror
  ).commands.register({
    id: 'go',
    label: 'Go',
    bindings: ['mod+alt+g'],
    run,
  })

  press('g', { altKey: true })

  expect(run).toHaveBeenCalledTimes(1)
})
