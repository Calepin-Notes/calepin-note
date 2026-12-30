import { expect, test } from 'vitest'
import { EditorState } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import { bindingFromCodeMirror, keyPlatform, type KeyPlatform } from '@/helpers/key_display'
import { bindingProblem } from '@/helpers/shortcuts'
import { messages } from '@/locales'
import { builtInCommandsOf, textEditingKeysOf } from './built_in_keys'
import { editorExtensions, type EditorSetup } from './setup'

/** Every key the editor binds, the user's shortcuts apart, as the app writes them. */
function boundKeys(platform: KeyPlatform): string[] {
  const setup: EditorSetup = {
    labels: { ...messages.en.editor, createNote: (title: string) => title } as never,
    ariaLabel: 'Content',
    links: { notes: () => [], body: async () => '', create: () => null, untitled: () => '' },
    keys: { bindings: [], builtIn: { customized: new Set(), bindings: [] } },
    onUpdate: () => undefined,
  }
  const state = EditorState.create({
    extensions: editorExtensions(setup, {
      readOnly: false,
      lineNumbers: true,
      wrap: 'smart',
      assistant: true,
    }),
  })
  const names = state
    .facet(keymap)
    .flat()
    .flatMap((binding) => {
      const key = binding[platform] ?? binding.key
      return key ? [key, ...(binding.shift ? [`Shift-${key}`] : [])] : []
    })
  return [...new Set(names.map((name) => bindingFromCodeMirror(name, platform)))]
}

// CodeMirror throws at every key press when a key is also the start of a
// sequence: a key bound by an extension must be in the shortcut list, among
// the keys of the text, or refused by `bindingProblem` (#482).
test('has no key of its own that a shortcut could take without a warning', () => {
  const platform = keyPlatform(navigator)
  const listed = new Set([
    ...builtInCommandsOf(platform).flatMap((command) => command.bindings),
    ...textEditingKeysOf(platform),
  ])

  const keys = boundKeys(platform)
  const unguarded = keys.filter((key) => !listed.has(key) && bindingProblem(key, 'editor') === null)

  expect(keys).toContain('alt+f10')
  expect(unguarded).toEqual([])
})
