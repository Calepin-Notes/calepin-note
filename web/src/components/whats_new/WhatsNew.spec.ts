import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import type { AuthUser } from '@calepin/shared'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import { i18n, setLocale } from '@/i18n'
import { buttonByText, testPlugins } from '@/test/components'
import { startTestLibrary } from '@/test/library'
import { newAccount } from '@/test/onboarding'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useWhatsNewStore } from '@/stores/whats_new'
import WhatsNewDialog from './WhatsNewDialog.vue'
import WhatsNewNotice from './WhatsNewNotice.vue'

const build = vi.hoisted(() => ({ appVersion: '0.4.2' as string | null }))
vi.mock('@/helpers/app_version', () => build)
vi.mock('@/whats_new/releases', () => ({
  whatsNewReleases: [
    { version: '0.4.0', date: '2026-12-28', items: { en: ['Export images'], fr: ['Exporter les images'] } },
  ],
}))

/** The notes screen, reduced to its main content, the notice and the dialog. */
const Screen = defineComponent({
  render: () => [h('main', { id: 'main-content', tabindex: -1 }), h(WhatsNewNotice), h(WhatsNewDialog)],
})
let wrapper: VueWrapper

async function mountScreen(overrides: Partial<AuthUser> = {}) {
  const account = newAccount({ onboardingCompleted: true, lastSeenVersion: '0.3.0', ...overrides })
  vi.spyOn(authApi, 'me').mockResolvedValue(account)
  vi.spyOn(accountApi, 'update').mockImplementation((input) =>
    Promise.resolve({ ...account, ...input } as AuthUser)
  )
  await useAuthStore().load()
  wrapper = mount(Screen, { global: { plugins: [i18n, ...testPlugins().slice(1)] }, attachTo: document.body })
  await flushPromises()
}
const notice = () => wrapper.get('[data-testid="whats-new-notice"]')
const dialog = () => wrapper.get<HTMLDialogElement>('[data-testid="whats-new-dialog"]')

beforeEach(async () => {
  build.appVersion = '0.4.2'
  await startTestLibrary()
})
afterEach(async () => {
  wrapper.unmount()
  setLocale('en')
  vi.restoreAllMocks()
  await useLibraryStore().stop()
})

test('announces the update in a live region', async () => {
  await mountScreen()

  expect(notice().attributes('role')).toBe('status')
  expect(notice().text()).toContain('Calepin Notes was updated (0.4.0)')
})

test('keeps an empty live region when there is nothing to announce', async () => {
  await mountScreen({ lastSeenVersion: '0.4.0' })

  expect(notice().text()).toBe('')
})

test('closing the notice hides it and gives the focus to the notes', async () => {
  await mountScreen()

  await notice().get('button[aria-label="Dismiss"]').trigger('click')
  await flushPromises()

  expect(notice().text()).toBe('')
  expect(dialog().element.open).toBe(false)
  expect(document.activeElement?.id).toBe('main-content')
})

test('the notice opens the news, then never comes back', async () => {
  await mountScreen()

  await buttonByText(wrapper, "See what's new").trigger('click')
  await flushPromises()

  expect(dialog().element.open).toBe(true)
  expect(dialog().get('h3').text()).toContain('Version 0.4.0')
  expect(dialog().get('h3').text()).toContain('2026')
  expect(
    dialog()
      .findAll('li')
      .map((item) => item.text())
  ).toEqual(['Export images'])

  await buttonByText(wrapper, 'Close').trigger('click')
  await flushPromises()
  expect(dialog().element.open).toBe(false)
  expect(notice().text()).toBe('')
})

test('speaks French to an account in French', async () => {
  await mountScreen({ locale: 'fr' })

  expect(notice().text()).toContain('Calepin Notes a été mis à jour (0.4.0)')
  useWhatsNewStore().show()
  await flushPromises()

  expect(dialog().get('h2').text()).toBe('Nouveautés')
  expect(dialog().get('li').text()).toBe('Exporter les images')
})

test('says so when this version has no news', async () => {
  build.appVersion = '0.3.0'
  await mountScreen()

  useWhatsNewStore().show()
  await flushPromises()

  expect(dialog().text()).toContain('Nothing to show for this version yet.')
})
