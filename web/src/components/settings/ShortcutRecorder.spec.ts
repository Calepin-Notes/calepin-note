import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import ShortcutRecorder from './ShortcutRecorder.vue'

function mountRecorder(conflictOf: (binding: string) => string | null = () => null) {
  return mount(ShortcutRecorder, {
    props: { conflictOf },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
}

const saveButton = (wrapper: ReturnType<typeof mountRecorder>) =>
  wrapper.findAll('button').find((button) => button.text() === 'Save')

test('records a chord and saves it', async () => {
  const wrapper = mountRecorder()
  const field = wrapper.get('input')

  await field.trigger('keydown', { key: 'Control', ctrlKey: true })
  await field.trigger('keydown', { key: 'y', ctrlKey: true })
  await saveButton(wrapper)?.trigger('click')

  expect(wrapper.emitted('save')).toEqual([['mod+y']])
  wrapper.unmount()
})

test('records a two-key sequence', async () => {
  const wrapper = mountRecorder()
  const field = wrapper.get('input')
  await field.trigger('keydown', { key: 'g' })
  await field.trigger('keydown', { key: 'x' })
  await saveButton(wrapper)?.trigger('click')
  expect(wrapper.emitted('save')).toEqual([['g x']])
  wrapper.unmount()
})

test('names a conflict and refuses to save it', async () => {
  const wrapper = mountRecorder((binding) => (binding === 'mod+k' ? 'Already used' : null))
  await wrapper.get('input').trigger('keydown', { key: 'k', ctrlKey: true })

  expect(wrapper.text()).toContain('Already used')
  expect(wrapper.get('input').attributes('aria-invalid')).toBe('true')
  expect(saveButton(wrapper)?.attributes('disabled')).toBeDefined()
  wrapper.unmount()
})

test('cannot save before a key is pressed, and Escape cancels', async () => {
  const wrapper = mountRecorder()
  expect(saveButton(wrapper)?.attributes('disabled')).toBeDefined()
  await wrapper.get('input').trigger('keydown', { key: 'Escape' })
  expect(wrapper.emitted('cancel')).toHaveLength(1)
  wrapper.unmount()
})

test('lets Tab move the focus on', async () => {
  const wrapper = mountRecorder()
  const event = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true })
  wrapper.get('input').element.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(false)
  wrapper.unmount()
})
