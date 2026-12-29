import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { buttonByText } from '@/test/components'
import { testI18n } from '@/test/i18n'
import { noticeMs, useNoticesStore } from '@/stores/notices'
import NoticeStack from './NoticeStack.vue'

vi.mock('./UpdateBanner.vue', () => ({ default: { template: '<i />' } }))

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => vi.useRealTimers())

const mountStack = () => mount(NoticeStack, { global: { plugins: [testI18n()] }, attachTo: document.body })

test('has its polite region before any message, and no empty alert', () => {
  const wrapper = mountStack()

  expect(wrapper.get('[role="status"]').text()).toBe('')
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  wrapper.unmount()
})

test('shows a message politely and an error at once, each named after its key', async () => {
  const wrapper = mountStack()
  const store = useNoticesStore()

  store.show({ key: 'copy', text: '<b>Copied</b>' })
  store.show({ key: 'export', text: 'Failed', tone: 'error', detail: 'disk full', duration: null })
  await wrapper.vm.$nextTick()

  expect(wrapper.get('[role="status"] [data-testid="copy-notice"]').text()).toBe('<b>Copied</b>')
  expect(wrapper.get('[role="alert"][data-testid="export-notice"]').text()).toContain('Failed')
  expect(wrapper.get('[data-testid="notice-detail"]').text()).toBe('disk full')
  wrapper.unmount()
})

test('runs the action once the notice is gone, and closes one that stays', async () => {
  const wrapper = mountStack()
  const store = useNoticesStore()
  const undo = vi.fn(() => expect(store.notices).toHaveLength(1))
  store.show({ key: 'trash', text: 'Moved', action: { label: 'Undo', run: undo } })
  store.show({ key: 'attachment', text: 'Refused', tone: 'error', duration: null })
  await wrapper.vm.$nextTick()
  expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Dismiss', 'Undo'])

  await buttonByText(wrapper, 'Undo').trigger('click')
  await flushPromises()
  expect(undo).toHaveBeenCalledOnce()

  await buttonByText(wrapper, 'Dismiss').trigger('click')
  expect(store.notices).toEqual([])
  wrapper.unmount()
})

test('a notice stays while its button has the focus or the pointer', async () => {
  vi.useFakeTimers()
  const wrapper = mountStack()
  const store = useNoticesStore()
  store.show({ key: 'trash', text: 'Moved', action: { label: 'Undo', run: () => undefined } })
  await wrapper.vm.$nextTick()
  const undo = buttonByText(wrapper, 'Undo')

  await undo.trigger('focusin')
  vi.advanceTimersByTime(noticeMs * 2)
  expect(store.notices).toHaveLength(1)

  await undo.trigger('focusout')
  vi.advanceTimersByTime(noticeMs)
  expect(store.notices).toHaveLength(0)
  wrapper.unmount()
})
