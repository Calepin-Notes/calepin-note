import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mountWithStores } from '@/test/components'
import { stubScreen } from '@/test/media'
import StartupScreen from './StartupScreen.vue'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => vi.unstubAllGlobals())

test('shows the logo and says the app is loading', () => {
  const wrapper = mountWithStores(StartupScreen)

  expect(wrapper.find('img').exists()).toBe(true)
  expect(wrapper.get('[role="status"]').text()).toBe('Loading…')
  expect(wrapper.find('[data-testid="startup-columns"]').exists()).toBe(false)
})

test.each([390, 1280])('shows the columns of the notes under one logo, %i px wide', (width) => {
  stubScreen(width)

  const wrapper = mountWithStores(StartupScreen, { columns: true })

  expect(wrapper.find('[data-testid="startup-columns"]').exists()).toBe(true)
  expect(wrapper.findAll('img')).toHaveLength(1)
})

test.each([false, true])('has one main region and one title (columns: %s)', (columns) => {
  const wrapper = mountWithStores(StartupScreen, { columns })

  expect(wrapper.findAll('main')).toHaveLength(1)
  expect(wrapper.findAll('h1').map((title) => title.text())).toEqual(['Calepin Notes'])
})

test.each([false, true])(
  'says the app could not load, with a button to reload (columns: %s)',
  async (columns) => {
    const reload = vi.fn()
    vi.stubGlobal('location', { ...window.location, reload })

    const wrapper = mountWithStores(StartupScreen, { columns, failed: true })
    await wrapper.get('button').trigger('click')

    expect(wrapper.get('[role="alert"]').text()).toContain('The app could not load')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="startup-columns"]').exists()).toBe(false)
    expect(wrapper.findAll('h1')).toHaveLength(1)
    expect(reload).toHaveBeenCalledTimes(1)
  }
)
