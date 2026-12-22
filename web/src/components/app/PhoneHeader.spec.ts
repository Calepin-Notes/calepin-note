import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { usePaletteStore } from '@/stores/palette'
import PhoneHeader from './PhoneHeader.vue'

beforeEach(async () => {
  await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('holds the logo, the sync status, the search and the account', async () => {
  const wrapper = mountWithStores(PhoneHeader, { email: 'alice@example.test', searchable: true })

  expect(wrapper.find('header img').exists()).toBe(true)
  expect(wrapper.find('[data-testid="phone-sync"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="account-menu"]').exists()).toBe(true)
  await wrapper.get('button[aria-label="Search and commands"]').trigger('click')

  expect(usePaletteStore().open).toBe(true)
})

test('has no search away from the notes screen, where the palette lives', () => {
  const wrapper = mountWithStores(PhoneHeader, { email: 'alice@example.test', searchable: false })

  expect(wrapper.find('button[aria-label="Search and commands"]').exists()).toBe(false)
})
