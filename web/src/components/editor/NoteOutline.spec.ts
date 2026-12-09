import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { useEditorStore } from '@/stores/editor'
import { useNavigationStore } from '@/stores/navigation'
import NoteOutline from './NoteOutline.vue'

const body = '# Intro\n\ntext\n\n## Details\n\nmore\n\n# End'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

async function openOutline(source = body) {
  const wrapper = mountWithStores(NoteOutline, { body: source })
  await wrapper.get('button[aria-label="Note outline"]').trigger('click')
  return wrapper
}

test('lists the headings, indented by level', async () => {
  const wrapper = await openOutline()
  const buttons = wrapper.findAll('[data-testid="note-outline"] button')
  expect(buttons.map((button) => button.text())).toEqual(['Intro', 'Details', 'End'])
  expect(buttons[1]?.classes()).toContain('pl-6')
})

test('marks the section holding the active line', async () => {
  const editor = useEditorStore()
  const wrapper = await openOutline()

  editor.activeLine = 6
  await nextTick()

  const current = wrapper.findAll('[aria-current="location"]')
  expect(current.map((button) => button.text())).toEqual(['Details'])
})

test('jumps to a heading of the open note', async () => {
  useNavigationStore().openNoteId = 'n1'
  const wrapper = await openOutline()

  await wrapper.findAll('[data-testid="note-outline"] button')[2]?.trigger('click')

  expect(useEditorStore().reveal).toEqual({ noteId: 'n1', target: { kind: 'lines', from: 9, to: 9 } })
})

test('says when the note has no headings', async () => {
  const wrapper = await openOutline('just text')
  expect(wrapper.text()).toContain('No headings in this note yet.')
})

test('opens when the outline command asks for it', async () => {
  const wrapper = mountWithStores(NoteOutline, { body })
  useEditorStore().requestOutline()
  await nextTick()
  await nextTick()
  expect(wrapper.find('[data-testid="note-outline"]').exists()).toBe(true)
})

test('moves between the headings with the arrow keys', async () => {
  const wrapper = await openOutline()
  await nextTick()
  const outline = wrapper.get('[data-testid="note-outline"]')
  const buttons = outline.findAll('button')
  ;(buttons[0]?.element as HTMLElement).focus()

  await outline.trigger('keydown', { key: 'ArrowDown' })
  expect(document.activeElement).toBe(buttons[1]?.element)
  await outline.trigger('keydown', { key: 'End' })

  expect(document.activeElement).toBe(buttons[2]?.element)
})
