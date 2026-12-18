import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h, KeepAlive, ref, shallowRef, type Component, type Ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAnchorScroll } from './useAnchorScroll'

const scrollIntoView = vi.fn()

afterEach(() => {
  scrollIntoView.mockClear()
})

/** Section with the `templates` anchor; `again` is its repeated scroll request. */
function sectionWithRequest(again?: Ref<number>) {
  return defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      useAnchorScroll('templates', root, { again })
      return () => h('div', { ref: (el) => (root.value = el as HTMLElement | null) })
    },
  })
}
const Section = sectionWithRequest()
Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: scrollIntoView, configurable: true })

async function routerAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:any(.*)*', component: { render: () => null } }],
  })
  await router.push(path)
  return router
}

test('scrolls the section into view when the address names its anchor', async () => {
  const router = await routerAt('/settings/notes#templates')

  mount(Section, { global: { plugins: [router] } })
  await flushPromises()

  expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
})

test('leaves the page where it is without the anchor', async () => {
  const router = await routerAt('/settings/notes')

  mount(Section, { global: { plugins: [router] } })
  await flushPromises()

  expect(scrollIntoView).not.toHaveBeenCalled()
})

test('scrolls again when its kept-alive tab comes back', async () => {
  const router = await routerAt('/settings/notes#templates')
  const Other = { render: () => h('p') }
  const shown = shallowRef<Component>(Section)
  mount({ render: () => h(KeepAlive, null, [h(shown.value)]) }, { global: { plugins: [router] } })
  await flushPromises()
  shown.value = Other
  await flushPromises()
  scrollIntoView.mockClear()

  shown.value = Section
  await flushPromises()

  expect(scrollIntoView).toHaveBeenCalledTimes(1)
})

test('scrolls when the address comes to name its anchor while the section is shown', async () => {
  const router = await routerAt('/settings/notes')
  mount(Section, { global: { plugins: [router] } })
  await flushPromises()

  await router.push('/settings/notes#templates')
  await flushPromises()

  expect(scrollIntoView).toHaveBeenCalledTimes(1)
})

test('scrolls again on a new request while the address already names the anchor', async () => {
  const router = await routerAt('/settings/notes#templates')
  const request = ref(0)
  mount(sectionWithRequest(request), { global: { plugins: [router] } })
  await flushPromises()
  scrollIntoView.mockClear()

  request.value += 1
  await flushPromises()

  expect(scrollIntoView).toHaveBeenCalledTimes(1)
})

test('a request without the anchor in the address leaves the page where it is', async () => {
  const router = await routerAt('/settings/notes')
  const request = ref(0)
  mount(sectionWithRequest(request), { global: { plugins: [router] } })
  await flushPromises()

  request.value += 1
  await flushPromises()

  expect(scrollIntoView).not.toHaveBeenCalled()
})
