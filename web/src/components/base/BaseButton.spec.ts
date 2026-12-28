import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import BaseButton from './BaseButton.vue'

test('renders a primary button by default', () => {
  const wrapper = mount(BaseButton, { slots: { default: 'Save' } })
  expect(wrapper.text()).toBe('Save')
  expect(wrapper.attributes('type')).toBe('button')
  expect(wrapper.classes()).toContain('bg-coral-deep')
})

test('renders the secondary variant', () => {
  const wrapper = mount(BaseButton, { props: { variant: 'secondary' } })
  expect(wrapper.classes()).toContain('border-cocoa-soft/75')
})

test('renders the danger variant', () => {
  const wrapper = mount(BaseButton, { props: { variant: 'danger' } })
  expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-danger', 'text-cream']))
  expect(wrapper.classes()).not.toContain('bg-coral-deep')
})

test('is disabled and busy while loading', () => {
  const wrapper = mount(BaseButton, { props: { loading: true, type: 'submit' } })
  expect(wrapper.attributes('disabled')).toBeDefined()
  expect(wrapper.attributes('aria-busy')).toBe('true')
  expect(wrapper.attributes('type')).toBe('submit')
})

test('emits clicks', async () => {
  const wrapper = mount(BaseButton)
  await wrapper.trigger('click')
  expect(wrapper.emitted('click')).toHaveLength(1)
})

test('renders a RouterLink with the button look when given a route', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings', name: 'settings', component: { render: () => null } },
    ],
  })
  const wrapper = mount(BaseButton, {
    props: { variant: 'secondary', to: { name: 'home' } },
    slots: { default: 'Back' },
    global: { plugins: [router] },
  })
  await router.push('/settings')

  await wrapper.get('a').trigger('click')
  await flushPromises()

  expect(wrapper.element.tagName).toBe('A')
  expect(wrapper.attributes('href')).toBe('/')
  expect(wrapper.attributes('type')).toBeUndefined()
  expect(wrapper.classes()).toEqual(
    expect.arrayContaining(['border-cocoa-soft/75', 'min-h-7', 'pointer-coarse:min-h-11', 'rounded-control'])
  )
  expect(router.currentRoute.value.name).toBe('home')
})

test('the primary hover state keeps the fill under the text, to stay readable', () => {
  const wrapper = mount(BaseButton, { slots: { default: 'Go' } })

  const classes = wrapper.classes()

  expect(classes).toContain('bg-coral-deep')
  expect(classes.some((name) => /^hover:bg-/.test(name))).toBe(false)
})
