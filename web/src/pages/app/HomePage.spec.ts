import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AuthUser } from '@calepin/shared'
import { freshTestDatabase, TEST_USER_ID } from '@/db/test_database'
import { testI18n } from '@/test/i18n'
import { eventually } from '@/test/library'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import HomePage from './HomePage.vue'

const user: AuthUser = {
  id: TEST_USER_ID,
  email: 'alice@example.test',
  emailVerified: true,
  locale: 'en',
  plan: 'free',
  createdAt: '2026-01-15T10:00:00.000Z',
}

let wrapper: ReturnType<typeof mount> | null = null

beforeEach(async () => {
  localStorage.clear()
  const pinia = createPinia()
  setActivePinia(pinia)
  await freshTestDatabase()
  useAuthStore().user = user
})
afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  vi.restoreAllMocks()
  await useLibraryStore().stop()
})

function mountPage() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/login', name: 'login', component: { render: () => null } },
    ],
  })
  wrapper = mount(HomePage, { global: { plugins: [testI18n(), router] }, attachTo: document.body })
  return wrapper
}

function retryButton(page: ReturnType<typeof mountPage>) {
  const button = page.findAll('button').find((candidate) => candidate.text() === 'Try again')
  if (!button) throw new Error('No retry button')
  return button
}

test('opens the library and shows the notes', async () => {
  const page = mountPage()

  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))
  expect(page.find('[data-testid="library-error"]').exists()).toBe(false)
})

test('shows an error with a retry button when the library cannot be opened', async () => {
  vi.spyOn(useLibraryStore(), 'start').mockRejectedValueOnce(new Error('blocked'))

  const page = mountPage()
  await flushPromises()

  expect(page.get('[data-testid="library-error"] [role="alert"]').text()).toContain('could not be opened')
  expect(page.text()).not.toContain('Loading…')
})

test('retrying opens the library after a failure', async () => {
  vi.spyOn(useLibraryStore(), 'start').mockRejectedValueOnce(new Error('blocked'))
  const page = mountPage()
  await flushPromises()

  await retryButton(page).trigger('click')

  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))
  expect(page.find('[data-testid="library-error"]').exists()).toBe(false)
})

test('shows the error when the open library stops working', async () => {
  const page = mountPage()
  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))

  useLibraryStore().failed = true
  await flushPromises()

  expect(page.find('[data-testid="library-error"]').exists()).toBe(true)
})

test('shows a failed sign-out inside the dialog', async () => {
  vi.spyOn(useAuthStore(), 'logout').mockRejectedValueOnce(new Error('boom'))
  const page = mountPage()
  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))
  await page
    .findAll('header button')
    .find((candidate) => candidate.text() === 'Sign out')
    ?.trigger('click')

  await page
    .findAll('dialog button')
    .find((candidate) => candidate.text() === 'Sign out')
    ?.trigger('click')

  await eventually(() =>
    expect(page.get('dialog [role="alert"]').text()).toBe('Something went wrong. Try again.')
  )
  expect(page.findAll('[role="alert"]')).toHaveLength(1)
})
