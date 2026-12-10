import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useAttachmentsStore } from '@/stores/attachments'
import { testI18n } from '@/test/i18n'
import AttachmentNotice from './AttachmentNotice.vue'

beforeEach(() => setActivePinia(createPinia()))

const mountNotice = () => mount(AttachmentNotice, { global: { plugins: [testI18n()] } })

test('shows nothing without a refused file', () => {
  expect(mountNotice().find('[data-testid="attachment-notice"]').exists()).toBe(false)
})

test('says which file was refused and why', async () => {
  const store = useAttachmentsStore()
  const notice = mountNotice()

  store.notice = { reason: 'not_image', filename: 'notes.pdf' }
  await notice.vm.$nextTick()

  expect(notice.get('[role="alert"]').text()).toContain('notes.pdf is not an image.')
})

test('has a message for each reason', async () => {
  const store = useAttachmentsStore()
  const notice = mountNotice()

  for (const reason of [
    'not_image',
    'unsupported',
    'unreadable',
    'too_large',
    'animated_too_large',
    'storage',
  ] as const) {
    store.notice = { reason, filename: 'x.png' }
    await notice.vm.$nextTick()
    expect(notice.get('[role="alert"]').text()).not.toContain('editor.image')
  }
})

test('goes away when dismissed', async () => {
  const store = useAttachmentsStore()
  store.notice = { reason: 'too_large', filename: 'big.png' }
  const notice = mountNotice()

  await notice.get('button').trigger('click')

  expect(store.notice).toBeNull()
  expect(notice.find('[data-testid="attachment-notice"]').exists()).toBe(false)
})
