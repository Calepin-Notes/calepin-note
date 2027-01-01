import { afterEach, beforeEach, expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { brand } from '@calepin/shared/brand'
import { i18n, setLocale } from '@/i18n'
import { testPlugins } from '@/test/components'
import { useDesktopUpdateStore } from '@/stores/desktop_update'
import PackageUpdateNotice from './PackageUpdateNotice.vue'

/** The notes screen, reduced to its main content and the notice. */
const Screen = defineComponent({
  render: () => [h('main', { id: 'main-content', tabindex: -1 }), h(PackageUpdateNotice)],
})
let wrapper: VueWrapper

async function mountWith(version: string | null) {
  wrapper = mount(Screen, { global: { plugins: [i18n, ...testPlugins().slice(1)] }, attachTo: document.body })
  useDesktopUpdateStore().available = version
  await flushPromises()
}
const notice = () => wrapper.get('[data-testid="package-update-notice"]')

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => {
  wrapper.unmount()
  setLocale('en')
})

test('keeps an empty live region when no newer version is known', async () => {
  await mountWith(null)

  expect(notice().attributes('role')).toBe('status')
  expect(notice().text()).toBe('')
})

test('names the newer version and links to its package', async () => {
  await mountWith('9.8.7')

  expect(notice().text()).toContain(`${brand.name} 9.8.7 is available`)
  const link = notice().get('a')
  expect(link.text()).toBe('Download the .deb')
  expect(link.attributes('href')).toBe(
    `https://github.com/${brand.downloadsRepository}/releases/latest/download/${brand.desktopDownloads.deb}`
  )
})

test('speaks French', async () => {
  setLocale('fr')
  await mountWith('9.8.7')

  expect(notice().text()).toContain(`${brand.name} 9.8.7 est disponible`)
  expect(notice().get('a').text()).toBe('Télécharger le .deb')
})

test('closing it hides it and gives the focus to the notes', async () => {
  await mountWith('9.8.7')

  await notice().get('button[aria-label="Dismiss"]').trigger('click')
  await flushPromises()

  expect(notice().text()).toBe('')
  expect(document.activeElement?.id).toBe('main-content')
})
