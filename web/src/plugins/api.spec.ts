import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { expect, test } from 'vitest'
import { fakePluginHost } from '@/test/plugins'
import { checkExtension, createPluginApi, initPluginInfo, isPluginModule, pluginCodeMirror } from './api'

const info = { id: 'p', name: 'P', version: '1.0.0' }

test('gives a plugin its own identity, frozen', () => {
  const api = createPluginApi(info, fakePluginHost())

  expect(api.plugin).toEqual({ id: 'p', name: 'P', version: '1.0.0' })
  expect(Object.isFrozen(api)).toBe(true)
  expect(Object.isFrozen(api.plugin)).toBe(true)
  expect(Object.isFrozen(api.ui)).toBe(true)
})

test('copies only the identity out of a manifest', () => {
  const manifest = { id: 'p', name: 'P', version: '1', main: 'main.js', author: 'Jane' }

  expect(Object.keys(createPluginApi(manifest, fakePluginHost()).plugin)).toEqual(['id', 'name', 'version'])
})

test('keys what a plugin adds with its id', () => {
  const host = fakePluginHost()
  const api = createPluginApi(info, host)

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
  const api = createPluginApi(info, fakePluginHost())

  expect(() => api.commands.register({ id: 'go', label: '', run: () => undefined })).toThrow(TypeError)
  expect(() => api.markdown.registerRule('rule' as never)).toThrow(TypeError)
  expect(() => api.ui.notify('   ')).toThrow(TypeError)
})

test('refuses an editor extension built with another copy of CodeMirror', () => {
  const foreign = { extension: {} }

  expect(() => checkExtension(foreign)).toThrow(/api\.codemirror/)
})

test("accepts an extension built with the app's CodeMirror", () => {
  const extension = pluginCodeMirror.state.EditorState.tabSize.of(4)

  expect(checkExtension(extension)).toBe(extension)
  expect(EditorState.create({ extensions: [extension] }).tabSize).toBe(4)
})

test("hands over the app's own CodeMirror modules", () => {
  expect(pluginCodeMirror.state.EditorState).toBe(EditorState)
  expect(pluginCodeMirror.view.EditorView).toBe(EditorView)
})

test('notifies through the host, as the plugin', () => {
  const host = fakePluginHost()

  createPluginApi(info, host).ui.notify('  Saved  ')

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
