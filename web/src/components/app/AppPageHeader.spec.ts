import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { cleanUpLibraryTest, startLibraryWithInbox, testPlugins } from '@/test/components'
import { stubScreen } from '@/test/media'
import { onboardingRouter } from '@/test/onboarding'
import AppPageHeader from './AppPageHeader.vue'

let wrapper: VueWrapper | null = null

beforeEach(async () => {
  await startLibraryWithInbox()
})
afterEach(async () => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
  await cleanUpLibraryTest()
})

async function mountHeader(width: number): Promise<VueWrapper> {
  stubScreen(width)
  wrapper = mount(AppPageHeader, {
    props: { title: 'Settings', backLabel: 'Back to notes' },
    global: { plugins: [...testPlugins(), await onboardingRouter('/help')] },
  })
  return wrapper
}

test('holds the way back, the title, the sync status and the account', async () => {
  const header = await mountHeader(1280)

  expect(header.get('h1').text()).toBe('Settings')
  expect(header.text()).toContain('Back to notes')
  expect(header.find('[data-testid="sync-indicator"]').exists()).toBe(true)
  expect(header.find('[data-testid="account-menu"]').exists()).toBe(true)
})

test("leaves the sync status and the account to a phone's header", async () => {
  const header = await mountHeader(390)

  expect(header.get('h1').text()).toBe('Settings')
  expect(header.find('[data-testid="sync-indicator"]').exists()).toBe(false)
  expect(header.find('[data-testid="account-menu"]').exists()).toBe(false)
})
