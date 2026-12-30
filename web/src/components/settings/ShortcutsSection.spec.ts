import { afterEach, beforeEach, expect, test } from 'vitest'
import { nextTick } from 'vue'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { useShortcutsStore } from '@/stores/shortcuts'
import ShortcutsSection from './ShortcutsSection.vue'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

const row = (wrapper: ReturnType<typeof mountWithStores>, id: string) => wrapper.get(`[data-command="${id}"]`)

test('lists the commands by context with their shortcuts', () => {
  const wrapper = mountWithStores(ShortcutsSection)
  expect(wrapper.findAll('h3').map((heading) => heading.text())).toEqual([
    'Everywhere',
    'Note list',
    'Editor',
  ])
  expect(row(wrapper, 'format.bold').findAll('kbd')).toHaveLength(1)
  expect(row(wrapper, 'layout.toggleList').text()).toContain('No shortcut')
})

test('filters the commands by fuzzy search', async () => {
  const wrapper = mountWithStores(ShortcutsSection)
  await wrapper.get('input').setValue('duplicate the note')
  expect(wrapper.findAll('[data-command]').map((item) => item.attributes('data-command'))).toEqual([
    'note.duplicate',
  ])

  await wrapper.get('input').setValue('zzzz')
  expect(wrapper.text()).toContain('No match')
})

test('changes a shortcut with the recorder', async () => {
  const wrapper = mountWithStores(ShortcutsSection)
  await row(wrapper, 'layout.toggleList').get('button').trigger('click')
  await row(wrapper, 'layout.toggleList')
    .get('input')
    .trigger('keydown', { key: 'y', ctrlKey: true, shiftKey: true })
  const save = row(wrapper, 'layout.toggleList')
    .findAll('button')
    .find((button) => button.text() === 'Save')
  await save?.trigger('click')

  expect(useShortcutsStore().overrides).toEqual({ 'layout.toggleList': ['mod+shift+y'] })
  expect(row(wrapper, 'layout.toggleList').text()).toContain('Custom')
})

test('names the command already using a binding', async () => {
  const wrapper = mountWithStores(ShortcutsSection)
  await row(wrapper, 'format.bold').get('button').trigger('click')
  await row(wrapper, 'format.bold').get('input').trigger('keydown', { key: 'k', ctrlKey: true })
  expect(row(wrapper, 'format.bold').text()).toContain(
    'Already used by “Open the command palette” (Everywhere)'
  )
})

test('disables and restores a shortcut, and restores everything', async () => {
  const wrapper = mountWithStores(ShortcutsSection)
  const disable = row(wrapper, 'note.duplicate')
    .findAll('button')
    .find((button) => button.text() === 'Disable')
  await disable?.trigger('click')
  expect(row(wrapper, 'note.duplicate').text()).toContain('No shortcut')

  const restore = row(wrapper, 'note.duplicate')
    .findAll('button')
    .find((button) => button.text() === 'Restore')
  await restore?.trigger('click')
  expect(useShortcutsStore().overrides).toEqual({})

  useShortcutsStore().disable('format.bold')
  await nextTick()
  await wrapper
    .findAll('button')
    .find((button) => button.text() === 'Restore all defaults')
    ?.trigger('click')
  expect(useShortcutsStore().overrides).toEqual({})
})

test('refuses to restore a key given to another command since, and names it', async () => {
  useShortcutsStore().setBindings('format.italic', ['mod+alt+y'])
  useShortcutsStore().setBindings('format.bold', ['mod+i x'])
  const wrapper = mountWithStores(ShortcutsSection)
  const restore = row(wrapper, 'format.italic')
    .findAll('button')
    .find((button) => button.text() === 'Restore')
  await restore?.trigger('click')

  expect(row(wrapper, 'format.italic').get('[role="alert"]').text()).toContain('already used by “Bold”')
  expect(useShortcutsStore().overrides).toHaveProperty(['format.italic'])
})
