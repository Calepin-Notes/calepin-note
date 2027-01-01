import { beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import type { Note } from '@calepin/shared'
import { useAttachmentsStore } from '@/stores/attachments'
import { useEditorStore } from '@/stores/editor'
import { useNoticesStore } from '@/stores/notices'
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

/** The panes of the current mode, once loaded (the editor and the preview are lazy). */
async function panesLoaded(wrapper: ReturnType<typeof mount>): Promise<void> {
  const mode = useEditorStore().mode
  await vi.waitFor(() => {
    if (mode !== 'preview') expect(wrapper.find('[data-testid="editor-stub"]').exists()).toBe(true)
    if (mode !== 'editor') expect(wrapper.find('[data-testid="preview-stub"]').exists()).toBe(true)
  })
}

async function mountBody() {
  const wrapper = mount(NoteBody, {
    props: { note, body, readOnly: false },
    global: { plugins: [testI18n()] },
  })
  await panesLoaded(wrapper)
  return wrapper
}

test('shows the panes of the chosen mode', async () => {
  const wrapper = await mountBody()
  expect(wrapper.find('[data-testid="preview-stub"]').exists()).toBe(false)

  useEditorStore().setMode('split')
  await nextTick()
  await panesLoaded(wrapper)

  expect(wrapper.find('[data-testid="editor-stub"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="preview-stub"]').exists()).toBe(true)
})

test('rewrites the body when a task is checked in the preview', async () => {
  useEditorStore().setMode('preview')
  const wrapper = await mountBody()

  wrapper.findComponent(NotePreview).vm.$emit('toggleTask', 3)

  expect(wrapper.emitted('change')?.[0]?.[0]).toBe('# Intro\n\n- [x] milk\n\n## Details\ntext')
})

test('deleting an image from the viewer removes its references and its file', async () => {
  const id = '0190c0de-0000-7000-8000-000000000001'
  const remove = vi.spyOn(useAttachmentsStore(), 'remove').mockResolvedValue(undefined)
  useEditorStore().setMode('preview')
  const wrapper = mount(NoteBody, {
    props: { note, body: `# Intro\n\n![cat](attachment:${id})\n\ntext`, readOnly: false },
    global: { plugins: [testI18n()] },
  })
  await panesLoaded(wrapper)

  wrapper.findComponent(NotePreview).vm.$emit('deleteImage', id)

  expect(wrapper.emitted('change')?.[0]?.[0]).toBe('# Intro\n\n\ntext')
  expect(remove).toHaveBeenCalledWith(id)
})

test('keeps the preview in step with the editor in split mode', async () => {
  useEditorStore().setMode('split')
  const wrapper = await mountBody()

  wrapper.findComponent(NoteEditor).vm.$emit('scroll', 5)

  expect(scrollToLine).toHaveBeenCalledWith(5)
})

test('reveals the heading a link points to', async () => {
  useEditorStore().setMode('split')
  await mountBody()

  useEditorStore().reveal = { noteId: 'note-1', target: { kind: 'heading', slug: 'details' } }

  await vi.waitFor(() => expect(revealLines).toHaveBeenCalledWith(5, 5))
  expect(scrollToLine).toHaveBeenCalledWith(5)
  expect(useEditorStore().reveal).toBeNull()
})

test('follows the editor cursor and scroll for the outline', async () => {
  const wrapper = await mountBody()

  wrapper.findComponent(NoteEditor).vm.$emit('cursor', 6)
  expect(useEditorStore().activeLine).toBe(6)
  wrapper.findComponent(NoteEditor).vm.$emit('scroll', 2)
  expect(useEditorStore().activeLine).toBe(2)
})

test('follows the preview scroll only when it is shown alone', async () => {
  useEditorStore().setMode('split')
  const wrapper = await mountBody()
  wrapper.findComponent(NotePreview).vm.$emit('scroll', 9)
  expect(useEditorStore().activeLine).toBe(1)

  useEditorStore().setMode('preview')
  await vi.waitFor(() => expect(useEditorStore().activeLine).toBe(4))

  wrapper.findComponent(NotePreview).vm.$emit('scroll', 9)
  expect(useEditorStore().activeLine).toBe(9)
})

test('reveals a link target once the lazy panes are loaded, on a first open', async () => {
  useEditorStore().setMode('split')
  useEditorStore().reveal = { noteId: 'note-1', target: { kind: 'lines', from: 3, to: 4 } }

  await mountBody()

  await vi.waitFor(() => expect(revealLines).toHaveBeenCalledWith(3, 4))
  expect(scrollToLine).toHaveBeenCalledWith(3)
  expect(useEditorStore().reveal).toBeNull()
})

/** Converts the list of the note from the preview, the parent storing the new body. */
async function convertFromPreview() {
  useEditorStore().setMode('preview')
  const wrapper = await mountBody()
  wrapper.findComponent(NotePreview).vm.$emit('convertList', 3, 'bullet')
  const converted = '# Intro\n\n- milk\n\n## Details\ntext'
  expect(wrapper.emitted('change')).toEqual([[converted]])
  await wrapper.setProps({ body: converted })
  return wrapper
}

test('converts a list from the preview, and undoes it from the notice', async () => {
  const wrapper = await convertFromPreview()
  const [notice] = useNoticesStore().notices
  expect(notice?.text).toBe('List converted')

  notice?.action?.run()

  expect(wrapper.emitted('change')?.[1]).toEqual([body])
})

test('undoing a conversion never overwrites what was typed since', async () => {
  const wrapper = await convertFromPreview()
  await wrapper.setProps({ body: 'typed since' })

  useNoticesStore().notices[0]?.action?.run()

  expect(wrapper.emitted('change')).toHaveLength(1)
})

test('the undo notice goes with the note', async () => {
  const wrapper = await convertFromPreview()
  await wrapper.setProps({ note: { id: 'note-2' } as Note })
  expect(useNoticesStore().notices).toEqual([])
})

test('converting where there is no list changes nothing', async () => {
  useEditorStore().setMode('preview')
  const wrapper = await mountBody()
  wrapper.findComponent(NotePreview).vm.$emit('convertList', 1, 'task')
  expect(wrapper.emitted('change')).toBeUndefined()
  expect(useNoticesStore().notices).toEqual([])
})
