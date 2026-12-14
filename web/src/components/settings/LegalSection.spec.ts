import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import LegalSection from './LegalSection.vue'

test('lists the legal pages under its own heading', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
  })
  await router.push('/settings')

  const wrapper = mount(LegalSection, { global: { plugins: [testI18n(), router] } })
  await flushPromises()

  expect(wrapper.get('h2').text()).toBe('Legal information')
  expect(wrapper.get('[data-testid="settings-legal-links"]').findAll('a')).toHaveLength(3)
  expect(wrapper.get('a').attributes('href')).toBe('/legal/terms')
})
