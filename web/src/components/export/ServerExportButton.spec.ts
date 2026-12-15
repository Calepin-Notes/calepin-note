import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises } from '@vue/test-utils'
import { ApiError } from '@/api/errors'
import { mountWithStores } from '@/test/components'
import ServerExportButton from './ServerExportButton.vue'

const downloads = vi.hoisted(() => [] as Array<{ blob: Blob; fileName: string }>)
vi.mock('@/helpers/download', () => ({
  downloadBlob: (blob: Blob, fileName: string) => downloads.push({ blob, fileName }),
}))

const account = vi.hoisted(() => vi.fn())
vi.mock('@/api/export', () => ({ exportApi: { account } }))

beforeEach(() => {
  setActivePinia(createPinia())
  downloads.length = 0
  account.mockReset()
})
afterEach(() => vi.restoreAllMocks())

test('downloads the archive from the server and announces it', async () => {
  const blob = new Blob(['zip'])
  account.mockResolvedValue({ blob, fileName: 'calepin-notes-account-2026-12-12.zip' })
  const wrapper = mountWithStores(ServerExportButton)
  expect(wrapper.get('button').text()).toBe('Download full export (server)')

  await wrapper.get('button').trigger('click')
  await flushPromises()

  expect(downloads).toEqual([{ blob, fileName: 'calepin-notes-account-2026-12-12.zip' }])
  expect(wrapper.get('[data-testid="export-server-status"]').text()).toBe(
    'Export complete: calepin-notes-account-2026-12-12.zip'
  )
  expect(wrapper.find('[role="alert"]').exists()).toBe(false)
})

test('shows a busy, disabled button while the server prepares the archive', async () => {
  account.mockReturnValue(new Promise(() => undefined))
  const wrapper = mountWithStores(ServerExportButton)

  await wrapper.get('button').trigger('click')

  const button = wrapper.get('button')
  expect(button.text()).toBe('Preparing the export…')
  expect(button.attributes('disabled')).toBeDefined()
})

test('explains the hourly limit after a 429', async () => {
  account.mockRejectedValue(new ApiError(429, 'E_TOO_MANY_REQUESTS'))
  const wrapper = mountWithStores(ServerExportButton)

  await wrapper.get('button').trigger('click')
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toContain('limit of full exports')
  expect(downloads).toEqual([])
})

test('says the server cannot be reached when offline', async () => {
  account.mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const wrapper = mountWithStores(ServerExportButton)

  await wrapper.get('button').trigger('click')
  await flushPromises()

  expect(wrapper.get('[role="alert"]').text()).toContain('cannot be reached')
})

test('starts one download at a time', async () => {
  account.mockReturnValue(new Promise(() => undefined))
  const wrapper = mountWithStores(ServerExportButton)

  await wrapper.get('button').trigger('click')
  await wrapper.get('button').trigger('click')

  expect(account).toHaveBeenCalledTimes(1)
})
