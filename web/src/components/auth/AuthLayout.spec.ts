import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { testI18n } from '@/test/i18n'
import AuthLayout from './AuthLayout.vue'

test('ends with the links to the legal pages', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
  })
  await router.push('/login')

  const wrapper = mount(AuthLayout, {
    props: { title: 'Sign in' },
    slots: { default: '<form />' },
    global: { plugins: [testI18n(), router] },
  })
  await flushPromises()

  expect(wrapper.get('h1').text()).toBe('Sign in')
  expect(
    wrapper
      .get('footer nav')
      .findAll('a')
      .map((link) => link.attributes('href'))
  ).toEqual(['/legal/terms', '/legal/privacy', '/legal/notice'])
})
