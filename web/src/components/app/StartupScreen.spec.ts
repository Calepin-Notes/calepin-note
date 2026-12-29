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
