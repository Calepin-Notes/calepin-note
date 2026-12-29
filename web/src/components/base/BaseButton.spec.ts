import { expect, test } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import BaseButton from './BaseButton.vue'

test('renders a primary button by default', () => {
  const wrapper = mount(BaseButton, { slots: { default: 'Save' } })
  expect(wrapper.text()).toBe('Save')
  expect(wrapper.attributes('type')).toBe('button')
  expect(wrapper.classes()).toContain('bg-accent-strong')
})

test('renders the secondary variant', () => {
  const wrapper = mount(BaseButton, { props: { variant: 'secondary' } })
  expect(wrapper.classes()).toContain('border-control')
})

test('renders the danger variant', () => {
  const wrapper = mount(BaseButton, { props: { variant: 'danger' } })
  expect(wrapper.classes()).toEqual(expect.arrayContaining(['bg-danger', 'text-page']))
  expect(wrapper.classes()).not.toContain('bg-accent-strong')
})

test('is disabled and busy while loading', () => {
  const wrapper = mount(BaseButton, { props: { loading: true, type: 'submit' } })
  expect(wrapper.attributes('disabled')).toBeDefined()
  expect(wrapper.attributes('aria-busy')).toBe('true')
  expect(wrapper.attributes('type')).toBe('submit')
})

test('shows a spinner while loading, over a label that keeps its place and its name', async () => {
  const wrapper = mount(BaseButton, { props: { loading: true }, slots: { default: 'Save' } })

  expect(wrapper.get('[data-testid="button-spinner"]').classes()).toContain('text-page')
  expect(wrapper.text()).toBe('Save')
  expect(wrapper.classes()).toContain('text-transparent')
  expect(wrapper.classes()).not.toContain('text-page')

  await wrapper.setProps({ loading: false })

  expect(wrapper.find('[data-testid="button-spinner"]').exists()).toBe(false)
  expect(wrapper.classes()).toContain('text-page')
})

test('renders the quiet variant, text alone until hovered', () => {
  const wrapper = mount(BaseButton, { props: { variant: 'quiet' } })
  expect(wrapper.classes()).toEqual(expect.arrayContaining(['text-ink', 'hover:bg-hover', 'min-h-7']))
  expect(wrapper.classes().some((name) => /^(?:bg|border)-/.test(name))).toBe(false)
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
    expect.arrayContaining(['border-control', 'min-h-7', 'pointer-coarse:min-h-11', 'rounded-control'])
  )
  expect(router.currentRoute.value.name).toBe('home')
})

test('the primary hover state keeps the fill under the text, to stay readable', () => {
  const wrapper = mount(BaseButton, { slots: { default: 'Go' } })

  const classes = wrapper.classes()

  expect(classes).toContain('bg-accent-strong')
  expect(classes.some((name) => /^hover:bg-/.test(name))).toBe(false)
})
