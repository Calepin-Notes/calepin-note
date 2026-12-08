import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { eventually } from '@/test/library'
import { useExportsStore } from '@/stores/exports'
import ExportAllButton from './ExportAllButton.vue'

const downloads = vi.hoisted(() => [] as string[])
vi.mock('@/helpers/download', () => ({
  downloadBlob: (_blob: Blob, fileName: string) => downloads.push(fileName),
}))

beforeEach(async () => {
  downloads.length = 0
  await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('downloads the archive and announces it', async () => {
  const wrapper = mountWithStores(ExportAllButton)
  expect(wrapper.get('button').text()).toBe('Export everything')

  await wrapper.get('button').trigger('click')

  await eventually(() => expect(downloads).toHaveLength(1))
  await eventually(() => expect(wrapper.get('[role="status"]').text()).toContain(downloads[0]))
})

test('shows a busy, disabled button while exporting', async () => {
  useExportsStore().busy = true
  const wrapper = mountWithStores(ExportAllButton)
  await wrapper.vm.$nextTick()
  const button = wrapper.get('button')
  expect(button.text()).toBe('Exporting…')
  expect(button.attributes('aria-busy')).toBe('true')
  expect(button.attributes('disabled')).toBeDefined()
})

test('shows a failure of the full export', async () => {
  useExportsStore().notice = { scope: 'all', outcome: 'failure', detail: 'disk full' }
  const wrapper = mountWithStores(ExportAllButton)
  await wrapper.vm.$nextTick()
  expect(wrapper.get('[role="alert"] [data-testid="export-failure-detail"]').text()).toBe('disk full')
})

test('does not show notices of the note menu', async () => {
  useExportsStore().notice = { scope: 'note', outcome: 'failure' }
  const wrapper = mountWithStores(ExportAllButton)
  await wrapper.vm.$nextTick()
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})
