import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick, ref, shallowRef } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { EditorSelection, EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { withSetup } from '@/test/components'
import { useEditorStore } from '@/stores/editor'
import { usePaletteEditorCommands } from './usePaletteEditorCommands'

beforeEach(() => setActivePinia(createPinia()))

function setup(selection = EditorSelection.single(0)) {
  const view = shallowRef<EditorView | null>(null)
  const created = new EditorView({ state: EditorState.create({ doc: 'b\na', selection }) })
  const readOnly = ref(false)
  const assistant = ref(true)
  const run = vi.fn()
  const { wrapper } = withSetup(() =>
    usePaletteEditorCommands({
      view,
      readOnly: () => readOnly.value,
      assistant: () => assistant.value,
      run,
    })
  )
  return { view, created, readOnly, assistant, run, wrapper, store: useEditorStore() }
}

test('takes the commands once the editor is there, gives them up with it', async () => {
  const { view, created, store, wrapper } = setup()
  expect(store.commandTarget).toBeNull()

  view.value = created
  await nextTick()
  expect(store.commandTarget).not.toBeNull()

  wrapper.unmount()
  expect(store.commandTarget).toBeNull()
})

test('leaves the commands to the editor that took its place', async () => {
  const { view, created, store, wrapper } = setup()
  view.value = created
  await nextTick()
  const other = { canRun: () => true, run: () => undefined }
  store.setCommandTarget(other)

  wrapper.unmount()

  expect(store.commandTarget).toStrictEqual(other)
})

test('offers the assistant on a selected passage, when it is on', async () => {
  const selected = setup(EditorSelection.single(0, 1))
  selected.view.value = selected.created
  await nextTick()
  expect(selected.store.commandTarget?.canRun('assistant.edit')).toBe(true)
  selected.assistant.value = false
  expect(selected.store.commandTarget?.canRun('assistant.edit')).toBe(false)

  const cursorOnly = setup()
  cursorOnly.view.value = cursorOnly.created
  await nextTick()
  expect(cursorOnly.store.commandTarget?.canRun('assistant.edit')).toBe(false)
})

test('runs a command by its id, and nothing for an unknown one', async () => {
  const { view, created, run, store } = setup()
  view.value = created
  await nextTick()

  store.commandTarget?.run('unknown')
  expect(run).not.toHaveBeenCalled()

  store.commandTarget?.run('lines.sort')
  expect(run).toHaveBeenCalledOnce()
})
