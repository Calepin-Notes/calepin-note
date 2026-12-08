import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { usePaletteStore } from '@/stores/palette'
import CommandPalette from './CommandPalette.vue'

let inboxId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

async function openPalette(query = '') {
  const wrapper = mountWithStores(CommandPalette)
  usePaletteStore().show(query)
  await nextTick()
  await nextTick()
  return wrapper
}

const options = (wrapper: Awaited<ReturnType<typeof openPalette>>) =>
  wrapper.findAll('[role="option"]').map((option) => option.text())

test('lists commands with their shortcut, but not itself', async () => {
  const wrapper = await openPalette('>')
  expect(options(wrapper).some((text) => text.startsWith('Show or hide the sidebar'))).toBe(true)
  expect(options(wrapper).some((text) => text.startsWith('Open the command palette'))).toBe(false)
  expect(wrapper.find('[data-testid="kbd"]').exists()).toBe(true)
})

test('hides commands that cannot run now', async () => {
  const wrapper = await openPalette('>preview')
  expect(options(wrapper)).toEqual([])
})

test('runs the highlighted command with Enter and closes', async () => {
  const wrapper = await openPalette('>sidebar')
  await wrapper.get('input[role="combobox"]').trigger('keydown', { key: 'Enter' })
  expect(useLayoutStore().columns.sidebar.collapsed).toBe(true)
  expect(usePaletteStore().open).toBe(false)
})

test('shows a notebook when one is chosen', async () => {
  const wrapper = await openPalette('/inbox')
  await wrapper.get('[role="option"]').trigger('click')
  expect(useNavigationStore().view).toEqual({ kind: 'notebook', id: inboxId })
})

test('jumps to a heading or a task of the open note', async () => {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await notes.update(note.id, { body: '# Plan\n\n- [ ] buy milk' })
  useNavigationStore().openNoteId = note.id
  await eventually(() => expect(useNavigationStore().openNote?.body).toContain('Plan'))
  const wrapper = await openPalette('@')

  expect(options(wrapper).map((text) => text.split('Heading')[0]?.split('Task')[0])).toEqual([
    'Plan',
    'buy milk',
  ])
  await wrapper.findAll('[role="option"]')[1]?.trigger('click')

  expect(useEditorStore().reveal).toEqual({ noteId: note.id, target: { kind: 'lines', from: 3, to: 3 } })
})

test('moves with the arrows and says when nothing matches', async () => {
  const wrapper = await openPalette('>')
  const input = wrapper.get('input[role="combobox"]')
  await input.trigger('keydown', { key: 'ArrowDown' })
  expect(wrapper.findAll('[role="option"]')[1]?.attributes('aria-selected')).toBe('true')

  await input.setValue('zzzz')
  expect(wrapper.text()).toContain('No match')
})
