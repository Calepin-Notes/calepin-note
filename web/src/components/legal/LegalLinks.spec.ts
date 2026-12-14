import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import LegalLinks from './LegalLinks.vue'

async function mountLinks(props: { align?: 'center' | 'start' } = {}) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
  })
  await router.push('/')
  const wrapper = mount(LegalLinks, { props, global: { plugins: [testI18n(), router] } })
  await flushPromises()
  return wrapper
}

test('links to the three legal pages in a labelled navigation', async () => {
  const wrapper = await mountLinks()

  expect(wrapper.get('nav').attributes('aria-label')).toBe('Legal information')
  expect(wrapper.findAll('a').map((link) => [link.text(), link.attributes('href')])).toEqual([
    ['Terms of use', '/legal/terms'],
    ['Privacy policy', '/legal/privacy'],
    ['Legal notice', '/legal/notice'],
  ])
})

test('is centered by default and can start on the left', async () => {
  const centered = await mountLinks()
  const start = await mountLinks({ align: 'start' })

  expect(centered.get('ul').classes()).toContain('justify-center')
  expect(start.get('ul').classes()).toContain('justify-start')
})
