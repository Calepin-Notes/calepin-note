import { afterEach, expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { ListKind } from '@/helpers/list_conversion'
import { testI18n } from '@/test/i18n'
import ListConvertMenu from './ListConvertMenu.vue'

async function mountMenu(kind: ListKind | null) {
  const anchor = document.body.appendChild(document.createElement('button'))
  const wrapper = mount(ListConvertMenu, {
    props: { anchor, kind },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  await flushPromises()
  return { anchor, wrapper }
}

afterEach(() => {
  document.body.innerHTML = ''
})

test('lists the four kinds, the current one checked and focused', async () => {
  const { anchor, wrapper } = await mountMenu('bullet')
  const items = wrapper.findAll('[role="menuitemradio"]')
  expect(items.map((item) => item.text())).toEqual([
    'Task list',
    'Bulleted list',
    'Numbered list',
    'Plain text',
  ])
  expect(document.activeElement?.textContent).toContain('Bulleted list')
  expect(anchor.getAttribute('aria-expanded')).toBe('true')
})

test('a mixed list has no kind checked, the first one takes the focus', async () => {
  const { wrapper } = await mountMenu(null)
  expect(wrapper.find('[aria-checked="true"]').exists()).toBe(false)
  expect(document.activeElement?.textContent).toContain('Task list')
})

test('arrows move the focus and a click chooses', async () => {
  const { wrapper } = await mountMenu('task')
  await wrapper.get('[role="menu"]').trigger('keydown', { key: 'ArrowDown' })
  expect(document.activeElement?.textContent).toContain('Bulleted list')
  await wrapper.findAll('[role="menuitemradio"]')[3]?.trigger('click')
  expect(wrapper.emitted('select')).toEqual([['plain']])
})

test('Escape closes and gives the focus back to the button', async () => {
  const { anchor, wrapper } = await mountMenu('task')
  await wrapper.get('[role="menu"]').trigger('keydown', { key: 'Escape' })
  expect(wrapper.emitted('close')).toBeTruthy()
  expect(document.activeElement).toBe(anchor)
  wrapper.unmount()
  expect(anchor.hasAttribute('aria-expanded')).toBe(false)
})

test('a press outside closes, one on the button does not', async () => {
  const { anchor, wrapper } = await mountMenu('task')
  anchor.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  expect(wrapper.emitted('close')).toBeUndefined()
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  expect(wrapper.emitted('close')).toHaveLength(1)
})
