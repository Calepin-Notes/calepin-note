import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { expect, test } from 'vitest'
import { fakePluginHost, testCodeMirror, testApiSource } from '@/test/plugins'
import { loadPluginCodeMirror } from './codemirror'
import { checkExtension, createPluginApi, initPluginInfo, isPluginModule, pluginApiFor } from './api'

const info = { id: 'p', name: 'P', version: '1.0.0' }

test('gives a plugin its own identity, frozen', () => {
  const api = createPluginApi(info, fakePluginHost(), testCodeMirror)

  expect(api.plugin).toEqual({ id: 'p', name: 'P', version: '1.0.0' })
  expect(Object.isFrozen(api)).toBe(true)
  expect(Object.isFrozen(api.plugin)).toBe(true)
  expect(Object.isFrozen(api.ui)).toBe(true)
})

test('copies only the identity out of a manifest', () => {
  const manifest = { id: 'p', name: 'P', version: '1', main: 'main.js', author: 'Jane' }

  expect(Object.keys(createPluginApi(manifest, fakePluginHost(), testCodeMirror).plugin)).toEqual([
    'id',
    'name',
    'version',
  ])
})

test('keys what a plugin adds with its id', () => {
  const host = fakePluginHost()
  const api = createPluginApi(info, host, testCodeMirror)

  api.commands.register({ id: 'go', label: 'Go', run: () => undefined })
  api.palette.registerSource({ id: 'src', name: 'Source', items: () => [], choose: () => undefined })
  api.ui.addHeaderButton({ id: 'btn', label: 'Button', run: () => undefined })
  api.ui.addNoteAction({ id: 'act', label: 'Action', run: () => undefined })
  api.ui.addSidebarSection({ id: 'sec', title: 'Section', items: () => [], choose: () => undefined })
  api.markdown.registerRule(() => undefined)
  api.editor.registerExtension(EditorView.lineWrapping)

  expect(host.added).toEqual([
    { kind: 'commands', key: 'p.go' },
    { kind: 'paletteSources', key: 'p.src' },
    { kind: 'headerButtons', key: 'p.btn' },
    { kind: 'noteActions', key: 'p.act' },
    { kind: 'sidebarSections', key: 'p.sec' },
    { kind: 'markdownRule', key: 'p' },
    { kind: 'editorExtension', key: 'p' },
  ])
})

test('refuses invalid input with a TypeError the plugin sees', () => {
  const api = createPluginApi(info, fakePluginHost(), testCodeMirror)

  expect(() => api.commands.register({ id: 'go', label: '', run: () => undefined })).toThrow(TypeError)
  expect(() => api.markdown.registerRule('rule' as never)).toThrow(TypeError)
  expect(() => api.ui.notify('   ')).toThrow(TypeError)
})

test('refuses an editor extension built with another copy of CodeMirror', () => {
  const foreign = { extension: {} }

  expect(() => checkExtension(foreign, testCodeMirror)).toThrow(/api\.codemirror/)
})

test("accepts an extension built with the app's CodeMirror", () => {
  const extension = testCodeMirror.state.EditorState.tabSize.of(4)

  expect(checkExtension(extension, testCodeMirror)).toBe(extension)
  expect(EditorState.create({ extensions: [extension] }).tabSize).toBe(4)
})

test("loads the app's own CodeMirror modules on demand, once", async () => {
  const modules = await loadPluginCodeMirror()

  expect(modules.state.EditorState).toBe(EditorState)
  expect(modules.view.EditorView).toBe(EditorView)
  expect(await loadPluginCodeMirror()).toBe(modules)
})

test('builds the API once the CodeMirror modules are there', async () => {
  const api = await pluginApiFor(info, testApiSource())

  expect(api.codemirror).toBe(testCodeMirror)
})

test('notifies through the host, as the plugin', () => {
  const host = fakePluginHost()

  createPluginApi(info, host, testCodeMirror).ui.notify('  Saved  ')

  expect(host.notify).toHaveBeenCalledWith({ id: 'p', name: 'P' }, 'Saved')
})

test('runs init.js under an id no plugin can have', () => {
  expect(initPluginInfo.id).toBe('init.js')
})

test('reads a default export from objects only', () => {
  expect(isPluginModule({ default: () => undefined })).toBe(true)
  expect(isPluginModule(null)).toBe(false)
  expect(isPluginModule('module')).toBe(false)
})

test('cuts a notice at 200 characters', () => {
  const host = fakePluginHost()

  createPluginApi(info, host, testCodeMirror).ui.notify('a'.repeat(250))

  expect(host.notify).toHaveBeenCalledWith({ id: 'p', name: 'P' }, 'a'.repeat(200))
})
