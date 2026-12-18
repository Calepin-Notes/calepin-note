import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h, KeepAlive, ref, shallowRef, type Component } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useAnchorScroll } from './useAnchorScroll'

const scrollIntoView = vi.fn()

afterEach(() => {
  scrollIntoView.mockClear()
})

const Section = defineComponent({
  setup() {
    const root = ref<HTMLElement | null>(null)
    useAnchorScroll('templates', root)
    return () => h('div', { ref: (el) => (root.value = el as HTMLElement | null) })
  },
})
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
