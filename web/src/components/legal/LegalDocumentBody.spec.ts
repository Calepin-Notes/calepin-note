// @vitest-environment jsdom
// jsdom: happy-dom drops the first element DOMPurify returns, which breaks the preview.
import { afterEach, expect, test, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import LegalDocumentBody from './LegalDocumentBody.vue'

vi.mock('@/markdown/highlighter', () => ({
  cachedHighlight: vi.fn(() => null),
  highlightBlocks: vi.fn(async () => false),
}))

const blank = { render: () => null }

async function mountBody(source: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: blank }],
  })
  await router.push('/legal/terms')
  const wrapper = mount(LegalDocumentBody, {
    props: { source },
    global: { plugins: [testI18n(), router] },
    attachTo: document.body,
  })
  await flushPromises()
  return { wrapper, router }
}

afterEach(() => {
  document.body.innerHTML = ''
})

test('renders the Markdown with the preview renderer', async () => {
  const { wrapper } = await mountBody('# Terms\n\n## Account\n\n> [!WARNING]\n> Provisional')

  expect(wrapper.get('h1').text()).toBe('Terms')
  expect(wrapper.get('h2').text()).toBe('Account')
  expect(wrapper.find('.markdown-alert-warning').exists()).toBe(true)
})

test('sanitizes the HTML like the preview', async () => {
  const { wrapper } = await mountBody('# Terms\n\n<script>alert(1)</script><img src="x" onerror="alert(1)">')

  expect(wrapper.find('script').exists()).toBe(false)
  expect(wrapper.html()).not.toContain('onerror')
})

test('a link to another legal page stays in the app', async () => {
  const { wrapper, router } = await mountBody('See the [privacy policy](/legal/privacy).')

  await wrapper.get('a').trigger('click')
  await flushPromises()

  expect(router.currentRoute.value.fullPath).toBe('/legal/privacy')
})

test('an outside link is left to the browser', async () => {
  const { wrapper, router } = await mountBody('See [the CNIL](https://www.cnil.fr).')
  const event = new MouseEvent('click', { bubbles: true, cancelable: true })

  wrapper.get('a').element.dispatchEvent(event)
  await flushPromises()

  expect(router.currentRoute.value.fullPath).toBe('/legal/terms')
  expect(event.defaultPrevented).toBe(false)
  event.preventDefault()
})
