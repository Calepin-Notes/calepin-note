import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import { undo } from '@codemirror/commands'
import { EditorSelection } from '@codemirror/state'
import type { EditorLabels } from '@/editor/facets'
import { useCodeMirror } from './useCodeMirror'

const labels: EditorLabels = {
  copyCode: 'Copy',
  codeCopied: 'Copied',
  createNote: (title) => title,
  slash: {},
  alerts: {},
}

function mountEditor(doc: string) {
  const state = {
    doc: ref(doc),
    ariaLabel: ref('Note content'),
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
          locale: () => 'en',
          links: { notes: () => [], create: () => null, untitled: () => '' },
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
