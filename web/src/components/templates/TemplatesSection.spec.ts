import { flushPromises } from '@vue/test-utils'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  buttonByText,
  cleanUpLibraryTest,
  dialogButton,
  mountWithStores,
  startLibraryWithInbox,
} from '@/test/components'
import { eventually } from '@/test/library'
import { useTemplatesStore } from '@/stores/templates'
import TemplatesSection from './TemplatesSection.vue'

beforeEach(startLibraryWithInbox)
afterEach(cleanUpLibraryTest)

type Wrapper = ReturnType<typeof mountWithStores>

const titles = () => useTemplatesStore().all.map((template) => template.title)
const rowTitles = (wrapper: Wrapper) =>
  wrapper.findAll('[data-testid="template-row"]').map((row) => row.get('button').text())

async function stored(title: string, body = ''): Promise<void> {
  await useTemplatesStore().create(title, body)
  await eventually(() => expect(titles()).toContain(title))
}

test('shows an empty state and the syntax reference', () => {
  const wrapper = mountWithStores(TemplatesSection)

  expect(wrapper.get('h2').text()).toBe('Templates')
  expect(wrapper.text()).toContain('No template yet.')
  const help = wrapper.get('[data-testid="template-help"]')
  expect(help.text()).toContain('{{date:YYYY-MM-DD}}')
  expect(help.text()).toContain('<!-- agent: … -->')
  expect(help.get('pre').text()).toContain('title: "Meeting {{date}}"')
})

test('lists the templates by name', async () => {
  await stored('Weekly')
  await stored('Daily')

  const wrapper = mountWithStores(TemplatesSection)

  await eventually(() => expect(rowTitles(wrapper)).toEqual(['Daily', 'Weekly']))
})

test('creates a template once it has a name', async () => {
  const wrapper = mountWithStores(TemplatesSection)

  await buttonByText(wrapper, 'New template').trigger('click')
  const save = dialogButton(wrapper, 'Save')
  expect(save.attributes('disabled')).toBeDefined()
  await wrapper.get('dialog input').setValue('  Journal ')
  await dialogButton(wrapper, 'Save').trigger('click')

  await eventually(() => expect(titles()).toEqual(['Journal']))
  expect(wrapper.find('dialog form').exists()).toBe(false)
})

test('renames a template from its row, keeping its content', async () => {
  await stored('Daily', '# Day')
  const wrapper = mountWithStores(TemplatesSection)
  await eventually(() => expect(rowTitles(wrapper)).toEqual(['Daily']))

  await wrapper.get('[data-testid="template-row"] button').trigger('click')
  const name = wrapper.get<HTMLInputElement>('dialog input')
  expect(name.element.value).toBe('Daily')
  await name.setValue('Journal')
  await dialogButton(wrapper, 'Save').trigger('click')

  await eventually(() =>
    expect(useTemplatesStore().all[0]).toMatchObject({ title: 'Journal', body: '# Day' })
  )
})

test('deletes a template after confirmation', async () => {
  await stored('Daily')
  const wrapper = mountWithStores(TemplatesSection)
  await eventually(() => expect(rowTitles(wrapper)).toEqual(['Daily']))

  await wrapper.get('button[aria-label="Actions for Daily"]').trigger('click')
  const remove = wrapper.findAll('[role="menuitem"]').find((item) => item.text() === 'Delete')
  await remove?.trigger('click')
  expect(wrapper.text()).toContain('« Daily » will be deleted on all your devices.')
  await dialogButton(wrapper, 'Delete').trigger('click')

  await eventually(() => expect(titles()).toEqual([]))
})

test('keeps the editor open with an alert when the template cannot be saved', async () => {
  vi.spyOn(useTemplatesStore(), 'create').mockRejectedValue(new Error('storage full'))
  const wrapper = mountWithStores(TemplatesSection)

  await buttonByText(wrapper, 'New template').trigger('click')
  await wrapper.get('dialog input').setValue('Journal')
  await dialogButton(wrapper, 'Save').trigger('click')
  await flushPromises()

  expect(wrapper.find('dialog form').exists()).toBe(true)
  expect(wrapper.get('[role="alert"]').text()).toContain('The template could not be saved.')
  expect(wrapper.get<HTMLInputElement>('dialog input').element.value).toBe('Journal')
})

test('shows an alert and keeps the template when it cannot be deleted', async () => {
  await stored('Daily')
  vi.spyOn(useTemplatesStore(), 'remove').mockRejectedValue(new Error('storage full'))
  const wrapper = mountWithStores(TemplatesSection)
  await eventually(() => expect(rowTitles(wrapper)).toEqual(['Daily']))

  await wrapper.get('button[aria-label="Actions for Daily"]').trigger('click')
  const remove = wrapper.findAll('[role="menuitem"]').find((item) => item.text() === 'Delete')
  await remove?.trigger('click')
  await dialogButton(wrapper, 'Delete').trigger('click')
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toContain('The template could not be deleted.')
  expect(rowTitles(wrapper)).toEqual(['Daily'])
})
