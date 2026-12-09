import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import type { Note } from '@calepin/shared'
import { useEditorStore } from '@/stores/editor'
import { testI18n } from '@/test/i18n'
import NotePreview from '@/components/preview/NotePreview.vue'
import NoteBody from './NoteBody.vue'
import NoteEditor from './NoteEditor.vue'

const { revealLines, scrollToLine, topLine } = vi.hoisted(() => ({
  revealLines: vi.fn(),
  scrollToLine: vi.fn(),
  topLine: vi.fn(() => 4),
}))

vi.mock('./NoteEditor.vue', async () => ({
  default: (await import('@/test/stub_pane')).stubPane('editor-stub', { revealLines }),
}))
vi.mock('@/components/preview/NotePreview.vue', async () => ({
  default: (await import('@/test/stub_pane')).stubPane('preview-stub', { scrollToLine, topLine }),
}))

const note = { id: 'note-1' } as Note
const body = '# Intro\n\n- [ ] milk\n\n## Details\ntext'

beforeEach(() => {
  setActivePinia(createPinia())
  revealLines.mockClear()
  scrollToLine.mockClear()
})

const mountBody = () =>
  mount(NoteBody, { props: { note, body, readOnly: false }, global: { plugins: [testI18n()] } })

test('shows the panes of the chosen mode', async () => {
  const wrapper = mountBody()
  expect(wrapper.find('[data-testid="preview-stub"]').exists()).toBe(false)

  useEditorStore().setMode('split')
  await nextTick()

  expect(wrapper.find('[data-testid="editor-stub"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="preview-stub"]').exists()).toBe(true)
})

test('rewrites the body when a task is checked in the preview', async () => {
  useEditorStore().setMode('preview')
  const wrapper = mountBody()

  wrapper.findComponent(NotePreview).vm.$emit('toggleTask', 3)

  expect(wrapper.emitted('change')?.[0]?.[0]).toBe('# Intro\n\n- [x] milk\n\n## Details\ntext')
})

test('keeps the preview in step with the editor in split mode', async () => {
  useEditorStore().setMode('split')
  const wrapper = mountBody()

  wrapper.findComponent(NoteEditor).vm.$emit('scroll', 5)

  expect(scrollToLine).toHaveBeenCalledWith(5)
})

test('reveals the heading a link points to', async () => {
  useEditorStore().setMode('split')
  mountBody()

  useEditorStore().reveal = { noteId: 'note-1', target: { kind: 'heading', slug: 'details' } }
  await nextTick()
  await nextTick()

  expect(revealLines).toHaveBeenCalledWith(5, 5)
  expect(scrollToLine).toHaveBeenCalledWith(5)
  expect(useEditorStore().reveal).toBeNull()
})

test('follows the editor cursor and scroll for the outline', () => {
  const wrapper = mountBody()

  wrapper.findComponent(NoteEditor).vm.$emit('cursor', 6)
  expect(useEditorStore().activeLine).toBe(6)
  wrapper.findComponent(NoteEditor).vm.$emit('scroll', 2)
  expect(useEditorStore().activeLine).toBe(2)
})

test('follows the preview scroll only when it is shown alone', async () => {
  useEditorStore().setMode('split')
  const wrapper = mountBody()
  wrapper.findComponent(NotePreview).vm.$emit('scroll', 9)
  expect(useEditorStore().activeLine).toBe(1)

  useEditorStore().setMode('preview')
  await nextTick()
  await nextTick()
  expect(useEditorStore().activeLine).toBe(4)

  wrapper.findComponent(NotePreview).vm.$emit('scroll', 9)
  expect(useEditorStore().activeLine).toBe(9)
})
