import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores, startLibraryWithInbox } from '@/test/components'
import { columnBounds } from '@/helpers/layout'
import { useLayoutStore } from '@/stores/layout'
import SidebarHeader from './SidebarHeader.vue'

beforeEach(async () => {
  await startLibraryWithInbox()
})
afterEach(cleanUpLibraryTest)

test('holds the logo and the account menu, and keeps the symbol alone in a narrow sidebar', async () => {
  const wrapper = mountWithStores(SidebarHeader)
  const logo = wrapper.get('img').attributes('src')
  expect(wrapper.find('[data-testid="account-menu"]').exists()).toBe(true)

  useLayoutStore().resize('sidebar', columnBounds.sidebar.min)
  await wrapper.vm.$nextTick()

  expect(wrapper.get('img').attributes('src')).not.toBe(logo)
})
