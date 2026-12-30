import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { undo } from '@codemirror/commands'
import { EditorSelection, EditorState, type Extension } from '@codemirror/state'
import { runScopeHandlers, type KeyBinding } from '@codemirror/view'
import type { EditorKeys } from '@/editor/editor_commands'
import type { EditorLabels } from '@/editor/facets'
import { useCodeMirror } from './useCodeMirror'

const labels: EditorLabels = {
  copyCode: 'Copy',
  codeCopied: 'Copied',
  createNote: (title) => title,
  slash: {},
  image: { size: 'Size', small: 'Small', medium: 'Medium', large: 'Large', original: 'Original' },
  urlPaste: {
    label: 'Link format',
    titled: 'Link with title',
    bare: 'Address only',
    autolink: 'In angle brackets',
  },
  assistant: { loading: 'Writing…', ready: (proposal) => `Proposal ready: ${proposal}` },
  alerts: {},
}

const keysOf = (bindings: KeyBinding[]): EditorKeys => ({
  bindings,
  builtIn: { customized: new Set(), bindings: [] },
})

function mountEditor(doc: string) {
  const state = {
    doc: ref(doc),
    ariaLabel: ref('Note content'),
    keys: shallowRef<EditorKeys>(keysOf([])),
    pluginExtensions: shallowRef<readonly Extension[]>([]),
    onChange: vi.fn(),
    editor: null as ReturnType<typeof useCodeMirror> | null,
  }
  const wrapper = mount(
    defineComponent({
      setup() {
        const host = ref<HTMLElement | null>(null)
        state.editor = useCodeMirror(host, {
          noteId: ref('n1'),
          doc: state.doc,
          options: ref({ readOnly: false, lineNumbers: false, wrap: 'smart' as const }),
          labels: ref(labels),
          ariaLabel: state.ariaLabel,
          keys: state.keys,
          pluginExtensions: state.pluginExtensions,
          links: { notes: () => [], body: async () => '', create: () => null, untitled: () => '' },
          onChange: state.onChange,
        })
        return () => h('div', { ref: host })
      },
    }),
    { attachTo: document.body }
  )
  return { ...state, wrapper }
}

let mounted: VueWrapper | null = null
afterEach(() => mounted?.unmount())

test('applies an outside change without moving the cursor or entering the undo history', async () => {
  const { doc, editor, onChange, wrapper } = mountEditor('- [ ] milk\nend')
  mounted = wrapper
  const view = editor?.view.value
  if (!view) throw new Error('no view')
  view.dispatch({ selection: EditorSelection.cursor(13) })

  doc.value = '- [x] milk\nend'
  await nextTick()

  expect(view.state.doc.toString()).toBe('- [x] milk\nend')
  expect(view.state.selection.main.head).toBe(13)
  expect(onChange).not.toHaveBeenCalled()
  expect(undo(view)).toBe(false)
})

test('an agent edit elsewhere in the note keeps the cursor and the user’s own undo', async () => {
  const { doc, editor, wrapper } = mountEditor('Title\n\nmy text')
  mounted = wrapper
  const view = editor?.view.value
  if (!view) throw new Error('no view')
  view.dispatch({
    changes: { from: 14, insert: '!' },
    selection: EditorSelection.cursor(15),
    userEvent: 'input.type',
  })

  // The agent appends a line at the end while the user types above it.
  doc.value = 'Title\n\nmy text!\nAgent line'
  await nextTick()

  expect(view.state.selection.main.head).toBe(15)
  expect(undo(view)).toBe(true)
  expect(view.state.doc.toString()).toBe('Title\n\nmy text\nAgent line')
})

test('reports the user’s own edits', () => {
  const { editor, onChange, wrapper } = mountEditor('a')
  mounted = wrapper
  editor?.view.value?.dispatch({ changes: { from: 1, insert: 'b' } })
  expect(onChange).toHaveBeenCalledWith('ab')
})

test('updates its accessible name when the language changes', async () => {
  const { ariaLabel, editor, wrapper } = mountEditor('')
  mounted = wrapper

  ariaLabel.value = 'Contenu de la note'
  await nextTick()

  expect(editor?.view.value?.contentDOM.getAttribute('aria-label')).toBe('Contenu de la note')
})

test('tracks the line of the cursor', () => {
  const { editor } = mountEditor('one\ntwo\nthree')
  editor?.view.value?.dispatch({ selection: EditorSelection.cursor(9) })
  expect(editor?.cursorLine.value).toBe(3)
})

test('runs the key bindings it is given, and the new ones once they change', async () => {
  const { editor, keys } = mountEditor('text')
  const first = vi.fn(() => true)
  const second = vi.fn(() => true)
  const view = editor?.view.value
  if (!view) throw new Error('no editor')
  const press = () =>
    runScopeHandlers(view, new KeyboardEvent('keydown', { key: 'y', ctrlKey: true }), 'editor')

  keys.value = keysOf([{ key: 'Ctrl-y', run: first }])
  await nextTick()
  press()
  keys.value = keysOf([{ key: 'Ctrl-y', run: second }])
  await nextTick()
  press()

  expect(first).toHaveBeenCalledTimes(1)
  expect(second).toHaveBeenCalledTimes(1)
})

test("applies a plugin's extension registered after the mount", async () => {
  const { editor, pluginExtensions, wrapper } = mountEditor('text')
  mounted = wrapper
  const view = editor?.view.value
  if (!view) throw new Error('no view')

  pluginExtensions.value = [EditorState.tabSize.of(7)]
  await nextTick()

  expect(view.state.tabSize).toBe(7)
})

test('scrolls the line of the cursor back into view', () => {
  const { editor, wrapper } = mountEditor('one\ntwo')
  mounted = wrapper
  const view = editor?.view.value
  if (!view) throw new Error('no view')
  view.dispatch({ selection: EditorSelection.cursor(5) })
  const dispatch = vi.spyOn(view, 'dispatch')

  editor?.revealCursor()

  const effect = dispatch.mock.calls[0]?.[0] as unknown as { effects: { value: { range: { head: number } } } }
  expect(effect.effects.value.range.head).toBe(5)
})
