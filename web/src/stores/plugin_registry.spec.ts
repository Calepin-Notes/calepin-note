import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { EditorView } from '@codemirror/view'
import { testCodeMirror } from '@/test/plugins'
import { createPluginApi } from '@/plugins/api'
import { pluginNoticeMs, usePluginRegistryStore } from './plugin_registry'

const info = { id: 'p', name: 'Plugin P', version: '1' }
const owner = { id: 'p', name: 'Plugin P' }

beforeEach(() => {
  setActivePinia(createPinia())
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

function api() {
  return createPluginApi(info, usePluginRegistryStore().host, testCodeMirror)
}

test('lists a registered command as an app command, at once', () => {
  const registry = usePluginRegistryStore()

  api().commands.register({ id: 'go', label: 'Go', bindings: ['mod+alt+g'], run: () => undefined })

  expect(registry.commands.map((command) => [command.id, command.text])).toEqual([['plugin.p.go', 'Go']])
})

test('keeps the contributions of each kind apart', () => {
  const registry = usePluginRegistryStore()

  api().ui.addHeaderButton({ id: 'b', label: 'B', run: () => undefined })
  api().ui.addNoteAction({ id: 'a', label: 'A', run: () => undefined })

  expect(registry.headerButtons.map((item) => item.key)).toEqual(['p.b'])
  expect(registry.noteActions.map((item) => item.key)).toEqual(['p.a'])
  expect(registry.sidebarSections).toEqual([])
})

test('keeps editor extensions as they are, never made reactive', () => {
  const registry = usePluginRegistryStore()

  api().editor.registerExtension(EditorView.lineWrapping)

  expect(registry.extensions[0]).toBe(EditorView.lineWrapping)
})

test('gives the plugin the editor of the open note', () => {
  const registry = usePluginRegistryStore()
  const view = new EditorView()

  registry.setEditorView(view)

  expect(api().editor.view()).toBe(view)
  view.destroy()
})

test("tells the app's language", () => {
  expect(['fr', 'en']).toContain(api().locale())
})

test('shows a plugin notice, then hides it', async () => {
  vi.useFakeTimers()
  const registry = usePluginRegistryStore()

  api().ui.notify('Done')
  await Promise.resolve()

  expect(registry.notice).toEqual({ kind: 'message', plugin: 'Plugin P', text: 'Done' })
  vi.advanceTimersByTime(pluginNoticeMs)
  expect(registry.notice).toBeNull()
})

test('reports what a callback throws instead of throwing it', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const registry = usePluginRegistryStore()

  const result = registry.call(owner, () => {
    throw new Error('broken')
  })

  expect(result).toBeUndefined()
  expect(error).toHaveBeenCalledWith('plugin p failed', expect.any(Error))
  await Promise.resolve()
  expect(registry.notice).toEqual({ kind: 'failed', plugin: 'Plugin P' })
})

test('reports a rejected promise and resolves to undefined', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const registry = usePluginRegistryStore()

  const result = await registry.call(owner, () => Promise.reject(new Error('later')))
  await Promise.resolve()

  expect(result).toBeUndefined()
  expect(registry.notice).toEqual({ kind: 'failed', plugin: 'Plugin P' })
})

test('hands back what a callback returns', () => {
  expect(usePluginRegistryStore().call(owner, () => 42)).toBe(42)
})

test('runs a plugin command through the guard', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const registry = usePluginRegistryStore()
  api().commands.register({
    id: 'go',
    label: 'Go',
    run: () => {
      throw new Error('broken')
    },
  })

  expect(() => registry.commands[0]?.run()).not.toThrow()
  await Promise.resolve()
  expect(registry.notice).toEqual({ kind: 'failed', plugin: 'Plugin P' })
})

test('changes no state while the caller computes: the notice comes after', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const registry = usePluginRegistryStore()

  registry.call(owner, () => {
    throw new Error('broken')
  })

  expect(registry.notice).toBeNull()
  await Promise.resolve()
  expect(registry.notice).not.toBeNull()
})

test('asks a failing enabled() once, then keeps its command off', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const registry = usePluginRegistryStore()
  const enabled = vi.fn(() => {
    throw new Error('broken')
  })
  api().commands.register({ id: 'go', label: 'Go', run: () => undefined, enabled })
  const command = registry.commands[0]

  const answers = [command?.enabled?.(), command?.enabled?.(), command?.enabled?.()]

  expect(answers).toEqual([false, false, false])
  expect(enabled).toHaveBeenCalledTimes(1)
  expect(error).toHaveBeenCalledTimes(1)
})
