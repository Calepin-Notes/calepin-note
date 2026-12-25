import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { useAttachmentsStore } from '@/stores/attachments'
import FailedUploads from './FailedUploads.vue'

beforeEach(async () => {
  await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

const uploads = [
  { id: 'a1', filename: 'cat.webp', noteTitle: 'Trip' },
  { id: 'a2', filename: 'dog.webp', noteTitle: '' },
]

test('renders nothing while no image was refused', () => {
  const wrapper = mountWithStores(FailedUploads)

  expect(wrapper.find('[data-testid="failed-uploads"]').exists()).toBe(false)
})

test('counts the refused images and lists each file with its note', () => {
  useAttachmentsStore().failedUploads = uploads
  const wrapper = mountWithStores(FailedUploads)

  expect(wrapper.get('button').text()).toBe('2 images could not be sent')
  expect(wrapper.findAll('[data-testid="failed-upload"]').map((item) => item.text())).toEqual([
    'cat.webp in “Trip”',
    'dog.webp in “Untitled”',
  ])
})

test('the list takes the focus, so that the keyboard can scroll it', () => {
  useAttachmentsStore().failedUploads = uploads
  const list = mountWithStores(FailedUploads).get('ul')

  expect(list.attributes('tabindex')).toBe('0')
  expect(list.attributes('aria-label')).toBe('2 images could not be sent')
})

test('says it is about to go, and sends the images again', async () => {
  const store = useAttachmentsStore()
  store.failedUploads = uploads.slice(0, 1)
  const retryFailed = vi.spyOn(store, 'retryFailed').mockResolvedValue()
  const wrapper = mountWithStores(FailedUploads)

  await wrapper.findAll('button')[1]?.trigger('click')

  expect(retryFailed).toHaveBeenCalledOnce()
  expect(wrapper.emitted('retry')).toHaveLength(1)
})
