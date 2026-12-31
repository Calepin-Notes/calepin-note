import { afterEach, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import ShortcutRecorder from './ShortcutRecorder.vue'

function mountRecorder(
  problemOf: (binding: string) => string | null = () => null,
  warningOf: (binding: string) => string | null = () => null
) {
  return mount(ShortcutRecorder, {
    props: { problemOf, warningOf },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
}

afterEach(() => vi.restoreAllMocks())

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

test('ignores the repeats of a held key', async () => {
  const wrapper = mountRecorder()
  const field = wrapper.get('input')

  await field.trigger('keydown', { key: 'k', ctrlKey: true })
  await field.trigger('keydown', { key: 'k', ctrlKey: true, repeat: true })
  await field.trigger('keydown', { key: 'k', ctrlKey: true, repeat: true })
  await saveButton(wrapper)?.trigger('click')

  expect(wrapper.emitted('save')).toEqual([['mod+k']])
  wrapper.unmount()
})

test('ignores the keys of an input method composing text', async () => {
  const wrapper = mountRecorder()
  const field = wrapper.get('input')

  await field.trigger('keydown', { key: 'g' })
  await field.trigger('keydown', { key: 'n', isComposing: true })
  await field.trigger('keydown', { key: 'Process', keyCode: 229 })
  await saveButton(wrapper)?.trigger('click')

  expect(wrapper.emitted('save')).toEqual([['g']])
  wrapper.unmount()
})

test('names a conflict and refuses to save it', async () => {
  const wrapper = mountRecorder((binding) => (binding === 'mod+k' ? 'Already used' : null))
  await wrapper.get('input').trigger('keydown', { key: 'k', ctrlKey: true })

  expect(wrapper.text()).toContain('Already used')
  expect(wrapper.get('input').attributes('aria-invalid')).toBe('true')
  expect(wrapper.find('[role=status] svg').exists()).toBe(true)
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

test('explains why a binding is refused and keeps Save disabled', async () => {
  const wrapper = mountRecorder((binding) => (binding === 'enter' ? 'Navigation key' : null))
  await wrapper.get('input').trigger('keydown', { key: 'Enter' })

  expect(wrapper.text()).toContain('Navigation key')
  expect(saveButton(wrapper)?.attributes('disabled')).toBeDefined()
  wrapper.unmount()
})

test('lets Tab move the focus on', async () => {
  const wrapper = mountRecorder()
  const event = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true })
  wrapper.get('input').element.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(false)
  wrapper.unmount()
})

test('records Control apart from Cmd on Apple platforms', async () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0)')
  const wrapper = mountRecorder()
  const field = wrapper.get('input')

  await field.trigger('keydown', { key: 'e', ctrlKey: true })
  expect((field.element as HTMLInputElement).value).toBe('⌃E')
  await saveButton(wrapper)?.trigger('click')
  expect(wrapper.emitted('save')).toEqual([['ctrl+e']])
  wrapper.unmount()

  const cmd = mountRecorder()
  await cmd.get('input').trigger('keydown', { key: 'e', metaKey: true })
  expect((cmd.get('input').element as HTMLInputElement).value).toBe('⌘E')
  cmd.unmount()
})

test('shows a warning and still saves', async () => {
  const wrapper = mountRecorder(undefined, () => 'Wins over a plugin')
  await wrapper.get('input').trigger('keydown', { key: 'y', ctrlKey: true })

  expect(wrapper.get('[role=status]').text()).toContain('Wins over a plugin')
  expect(wrapper.get('input').attributes('aria-invalid')).toBeUndefined()
  await saveButton(wrapper)?.trigger('click')
  expect(wrapper.emitted('save')).toEqual([['mod+y']])
  wrapper.unmount()
})
