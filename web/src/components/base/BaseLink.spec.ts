import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import BaseLink from './BaseLink.vue'

test('renders an in-app link', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/x', component: { template: '<p/>' } }],
  })
  const wrapper = mount(BaseLink, {
    props: { to: '/x' },
    slots: { default: 'Go' },
    global: { plugins: [router] },
  })
  await router.isReady()
  expect(wrapper.get('a').attributes('href')).toBe('/x')
  expect(wrapper.text()).toBe('Go')
})
