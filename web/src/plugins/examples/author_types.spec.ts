import { expect, expectTypeOf, test } from 'vitest'
import { EditorView } from '@codemirror/view'
import { fakePluginHost, testCodeMirror } from '@/test/plugins'
import { pluginIcons } from '@/helpers/plugin_contributions'
import type * as Author from '../../../../examples/plugins/calepin-plugin'
import {
  createPluginApi,
  type PluginApi,
  type PluginIcon,
  type PluginListItem,
  type PluginNote,
} from '@/plugins/api'

/**
 * The types plugin authors get (`examples/plugins/calepin-plugin.d.ts`) are
 * written by hand: these checks fail as soon as they and the app's API part.
 */

test("the app's API is what authors are told it is", () => {
  expectTypeOf<PluginApi>().toExtend<Author.PluginApi>()
  expectTypeOf<PluginApi['codemirror']>().toExtend<Author.PluginCodeMirror>()
  expectTypeOf<Author.PluginCodeMirror>().toExtend<PluginApi['codemirror']>()
  expectTypeOf<PluginApi['plugin']>().toEqualTypeOf<Author.PluginInfo>()
})

test('the note, list items and icons are the same on both sides', () => {
  expectTypeOf<Author.PluginNote>().toEqualTypeOf<PluginNote>()
  expectTypeOf<Author.PluginListItem>().toEqualTypeOf<PluginListItem>()
  expectTypeOf<Author.PluginIcon>().toEqualTypeOf<PluginIcon>()
})

test('the icons authors may name are the ones the app draws', () => {
  const icons: Author.PluginIcon[] = [...pluginIcons]

  expect(icons).toHaveLength(12)
})

test("what the authors' types allow, every option set, the app takes", () => {
  const host = fakePluginHost()
  const api: Author.PluginApi = createPluginApi({ id: 'p', name: 'P', version: '1' }, host, testCodeMirror)
  const list = { items: () => [{ id: 'a', label: 'A' }], choose: () => undefined }

  api.commands.register({ id: 'go', label: 'Go', bindings: ['mod+alt+g'], run: () => 1, enabled: () => true })
  api.palette.registerSource({ id: 'src', name: 'Source', ...list })
  api.editor.registerExtension(EditorView.lineWrapping)
  api.markdown.registerRule((md) => md.disable('linkify', true))
  api.ui.addHeaderButton({ id: 'btn', label: 'Button', icon: 'star', run: (note) => note.body })
  api.ui.addNoteAction({ id: 'act', label: 'Action', run: async () => undefined })
  api.ui.addSidebarSection({ id: 'sec', title: 'Section', ...list })
  api.ui.notify('Done')

  expect(host.added.map(({ kind }) => kind)).toEqual([
    'commands',
    'paletteSources',
    'editorExtension',
    'markdownRule',
    'headerButtons',
    'noteActions',
    'sidebarSections',
  ])
  expect(host.notify).toHaveBeenCalledOnce()
})
