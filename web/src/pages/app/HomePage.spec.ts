import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { h } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AuthUser } from '@calepin/shared'
import { freshTestDatabase, TEST_USER_ID } from '@/db/test_database'
import { testI18n } from '@/test/i18n'
import { eventually } from '@/test/library'
import Dexie from 'dexie'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useSyncStore } from '@/stores/sync'
import { useEditorStore } from '@/stores/editor'
import { authApi } from '@/api/auth'
import { syncApi } from '@/api/sync'
import { ApiError } from '@/api/errors'
import { buildNote } from '@/helpers/entities'
import { localDatabaseName } from '@/helpers/local_database'
import LogoutDialog from '@/components/app/LogoutDialog.vue'
import SignOutSection from '@/components/settings/account/SignOutSection.vue'
import AppShell from '@/components/app/AppShell.vue'
import { PERSIST_REQUESTED_KEY } from '@/helpers/storage_persistence'
import HomePage from './HomePage.vue'
import { deviceTimeZone } from '@/helpers/time_zone'
import { stubScreen } from '@/test/media'
import { useLayoutStore } from '@/stores/layout'

vi.mock('@/api/realtime', () => ({ connectRealtime: () => ({ close: () => undefined }) }))

const user: AuthUser = {
  id: TEST_USER_ID,
  email: 'alice@example.test',
  emailVerified: true,
  verificationExempt: false,
  locale: 'en',
  timeZone: deviceTimeZone() ?? 'UTC',
  theme: 'calepin',
  themeStepSeen: true,
  onboardingCompleted: true,
  lastSeenVersion: null,
  twoFactorEnabled: false,
  mcpEnabled: true,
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
  useAuthStore().loaded = true
  // An empty server: the page starts syncing once the library is open.
  vi.spyOn(syncApi, 'push').mockResolvedValue({ results: [] })
  vi.spyOn(syncApi, 'pull').mockResolvedValue({ changes: [], next_seq: 0, has_more: false })
})
afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  await useSyncStore().stop()
  await useLibraryStore().stop()
  // After the engine stopped: its last cycle must not reach the real API.
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

let router: ReturnType<typeof createRouter>

function mountPage() {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      // HomePage is the signed-in layout: its RouterView shows the notes screen.
      { path: '/', name: 'home', component: AppShell, meta: { requiresAuth: true } },
      {
        path: '/settings',
        name: 'settings',
        component: { render: () => [h('p', 'Settings stub'), h(SignOutSection)] },
      },
      { path: '/stats', name: 'stats', component: { render: () => null } },
      { path: '/help', name: 'help', component: { render: () => null } },
      { path: '/present/:id', name: 'present', component: { render: () => h('p', 'Presentation stub') } },
      { path: '/login', name: 'login', component: { render: () => null } },
    ],
  })
  // As the app's own guard does.
  router.beforeEach(async (to) => {
    await useAuthStore()
      .load()
      .catch(() => undefined)
    return to.meta.requiresAuth && !useAuthStore().user ? { name: 'login' } : true
  })
  wrapper = mount(HomePage, { global: { plugins: [testI18n(), router] }, attachTo: document.body })
  return wrapper
}

async function mountReady() {
  const page = mountPage()
  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))
  return page
}

/** The way a user signs out: the button of the settings. */
async function openLogoutDialog(page: ReturnType<typeof mountPage>) {
  await router.push({ name: 'settings' })
  await flushPromises()
  await page.get('[data-testid="settings-sign-out"]').trigger('click')
}

async function signOutWith(page: ReturnType<typeof mountPage>, wipe: boolean) {
  await openLogoutDialog(page)
  const dialogButton = (text: string) =>
    page.findAll('dialog button').find((candidate) => candidate.text() === text)
  if (!wipe) return dialogButton('Sign out')?.trigger('click')
  await dialogButton("Sign out and erase this device's data")?.trigger('click')
  await dialogButton('Erase for good')?.trigger('click')
}

async function chooseInAccountMenu(page: ReturnType<typeof mountPage>, name: string) {
  await page.get('[data-testid="account-menu"] button').trigger('click')
  await page
    .findAll('[role="menuitem"]')
    .find((item) => item.text() === name)
    ?.trigger('click')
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

test('a header offers the account menu only when the library cannot be opened', async () => {
  vi.spyOn(useLibraryStore(), 'start').mockRejectedValueOnce(new Error('blocked'))
  const page = mountPage()
  await flushPromises()
  await chooseInAccountMenu(page, 'Sign out')
  expect(page.getComponent(LogoutDialog).props('open')).toBe(true)

  await retryButton(page).trigger('click')
  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))
  expect(page.find('header').exists()).toBe(false)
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
  await openLogoutDialog(page)

  await page
    .findAll('dialog button')
    .find((candidate) => candidate.text() === 'Sign out')
    ?.trigger('click')

  await eventually(() =>
    expect(page.get('dialog [role="alert"]').text()).toBe('Something went wrong. Try again.')
  )
  expect(page.findAll('[role="alert"]')).toHaveLength(1)
})

test('starts syncing the opened library of the signed-in user', async () => {
  const start = vi.spyOn(useSyncStore(), 'start').mockResolvedValue()

  const page = mountPage()

  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))
  expect(start).toHaveBeenCalledWith(TEST_USER_ID)
})

test('does not start syncing when the library cannot be opened', async () => {
  vi.spyOn(useLibraryStore(), 'start').mockRejectedValueOnce(new Error('blocked'))
  const start = vi.spyOn(useSyncStore(), 'start')

  const page = mountPage()
  await flushPromises()

  expect(page.find('[data-testid="library-error"]').exists()).toBe(true)
  expect(start).not.toHaveBeenCalled()
})

test('signing out stops syncing before closing the library', async () => {
  vi.spyOn(useSyncStore(), 'start').mockResolvedValue()
  vi.spyOn(useAuthStore(), 'logout').mockResolvedValue()
  const calls: string[] = []
  vi.spyOn(useSyncStore(), 'stop').mockImplementation(async () => void calls.push('sync'))
  const stopLibrary = useLibraryStore().stop
  vi.spyOn(useLibraryStore(), 'stop').mockImplementation(async () => {
    calls.push('library')
    await stopLibrary()
  })
  const page = mountPage()
  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))
  await openLogoutDialog(page)

  await page
    .findAll('dialog button')
    .find((candidate) => candidate.text() === 'Sign out')
    ?.trigger('click')

  await eventually(() => expect(calls).toEqual(['sync', 'library']))
})

test('renders nothing without a signed-in user', () => {
  useAuthStore().user = null
  const start = vi.spyOn(useLibraryStore(), 'start')

  const page = mountPage()

  expect(page.text()).toBe('')
  expect(start).not.toHaveBeenCalled()
})

test('opens the library of the signed-in user, then creates the default notebook with its localized name', async () => {
  const calls: string[] = []
  const library = useLibraryStore()
  const startLibrary = library.start
  vi.spyOn(library, 'start').mockImplementation(async (id) => {
    calls.push(`library:${id}`)
    await startLibrary(id)
  })
  const notebooks = useNotebooksStore()
  const ensureDefault = notebooks.ensureDefault
  vi.spyOn(notebooks, 'ensureDefault').mockImplementation(async (name) => {
    calls.push(`default:${name}`)
    await ensureDefault(name)
  })

  await mountReady()

  await eventually(() => expect(calls).toEqual([`library:${TEST_USER_ID}`, 'default:Inbox']))
  await eventually(() => expect(notebooks.defaultNotebook?.name).toBe('Inbox'))
})

test('signing out saves the draft first, then closes the session, stops, resets and goes to the login page', async () => {
  const calls: string[] = []
  const library = useLibraryStore()
  vi.spyOn(library, 'flushPending').mockImplementation(async () => void calls.push('flush'))
  vi.spyOn(useAuthStore(), 'logout').mockImplementation(async () => {
    calls.push('logout')
    useAuthStore().user = null
  })
  const stopLibrary = library.stop
  vi.spyOn(library, 'stop').mockImplementation(async () => {
    calls.push('library')
    await stopLibrary()
  })
  const navigation = useNavigationStore()
  vi.spyOn(navigation, 'reset').mockImplementation(() => void calls.push('reset'))
  const page = await mountReady()

  await signOutWith(page, false)

  await eventually(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(calls.slice(0, 2)).toEqual(['flush', 'logout'])
  expect(calls.indexOf('library')).toBeLessThan(calls.indexOf('reset'))
  expect(await Dexie.exists(localDatabaseName(TEST_USER_ID))).toBe(true)
})

test('signing out and erasing deletes the local database', async () => {
  vi.spyOn(useAuthStore(), 'logout').mockResolvedValue()
  const page = await mountReady()

  await signOutWith(page, true)

  await eventually(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(await Dexie.exists(localDatabaseName(TEST_USER_ID))).toBe(false)
})

test('a failed sign-out keeps the user on the page with the dialog open', async () => {
  vi.spyOn(useAuthStore(), 'logout').mockRejectedValueOnce(new Error('boom'))
  const stop = vi.spyOn(useLibraryStore(), 'stop')
  const page = await mountReady()

  await signOutWith(page, false)

  await eventually(() => expect(page.find('dialog [role="alert"]').exists()).toBe(true))
  expect(page.findComponent(LogoutDialog).props('open')).toBe(true)
  expect(router.currentRoute.value.name).not.toBe('login')
  expect(stop).not.toHaveBeenCalled()
})

test('another tab signing in as another account stops syncing here, keeps the outbox and goes to the login page', async () => {
  // Pushes fail: the note written here stays in the outbox, whatever cycle runs.
  vi.mocked(syncApi.push).mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const page = await mountReady()
  const note = buildNote(
    { userId: TEST_USER_ID, id: 'pending', now: '2026-01-01T00:00:00.000Z' },
    { notebookId: 'nb' }
  )
  await useLibraryStore().transact((tx) => tx.put([{ entity: 'notes', record: note }]))
  const other = JSON.stringify({ ...user, id: 'someone-else', email: 'bob@example.test' })
  localStorage.setItem('auth.user', other)

  window.dispatchEvent(new StorageEvent('storage', { key: 'auth.user', newValue: other }))

  await eventually(() => expect(router.currentRoute.value.name).toBe('login'))
  expect(useLibraryStore().ready).toBe(false)
  expect(await useSyncStore().syncNow()).toBeNull()
  expect(page.find('*').exists() && page.text()).toBeFalsy()
  expect(localStorage.getItem('auth.user')).toBe(other)
  const db = new Dexie(localDatabaseName(TEST_USER_ID))
  await db.open()
  expect((await db.table('outbox').toArray()).map((entry) => entry.id)).toContain('pending')
  db.close()
})

test("the server naming another account closes this one's notes, then opens that account's", async () => {
  await mountReady()
  const start = vi.spyOn(useLibraryStore(), 'start')
  const other = { ...user, id: 'someone-else', email: 'bob@example.test' }
  vi.spyOn(authApi, 'me').mockResolvedValue(other)
  const auth = useAuthStore()

  // What the check of the device's profile does with another account's answer.
  auth.loaded = false
  localStorage.removeItem('auth.user')
  auth.user = null
  auth.sessionChangedElsewhere += 1

  await eventually(() => expect(start).toHaveBeenCalledWith('someone-else'))
  expect(auth.user).toMatchObject({ id: 'someone-else' })
  expect(router.currentRoute.value.name).toBe('home')
  await eventually(() => expect(useLibraryStore().ready).toBe(true))
})

test('shows the columns, empty, until the notes of the device are read', async () => {
  let open = () => {}
  const start = useLibraryStore().start
  vi.spyOn(useLibraryStore(), 'start').mockImplementation(async (id) => {
    await new Promise<void>((resolve) => (open = resolve))
    await start(id)
  })

  const page = mountPage()
  await eventually(() => expect(page.find('[data-testid="startup-columns"]').exists()).toBe(true))
  open()

  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))
  expect(page.find('[data-testid="startup-columns"]').exists()).toBe(false)
})

test('shows the settings page in the signed-in layout, keeping the library open', async () => {
  const page = await mountReady()

  await router.push({ name: 'settings' })

  await eventually(() => expect(page.text()).toContain('Settings stub'))
  expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(false)
  expect(useLibraryStore().ready).toBe(true)
})

test('asks once for persistent storage on the first launch', async () => {
  const persist = vi.fn(() => Promise.resolve(true))
  // happy-dom has no Storage API: defined for this test only.
  Object.defineProperty(navigator, 'storage', {
    value: { persisted: () => Promise.resolve(false), persist },
    configurable: true,
  })
  try {
    await mountReady()

    await eventually(() => expect(persist).toHaveBeenCalledOnce())
    expect(localStorage.getItem(PERSIST_REQUESTED_KEY)).not.toBeNull()
  } finally {
    Reflect.deleteProperty(navigator, 'storage')
  }
})

test('editor and note shortcuts do nothing on the settings page', async () => {
  const page = await mountReady()
  useNavigationStore().openNoteId = 'any-note'
  const before = useEditorStore().mode
  await router.push({ name: 'settings' })
  await eventually(() => expect(page.text()).toContain('Settings stub'))
  const press = (init: KeyboardEventInit) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { ctrlKey: true, cancelable: true, ...init }))

  const focus = press({ key: 'd', shiftKey: true })
  const split = press({ key: 'p' })
  await flushPromises()

  expect(useEditorStore().focusMode).toBe(false)
  expect(useEditorStore().mode).toBe(before)
  expect([focus, split]).toEqual([true, true])
})

test('editor shortcuts still work on the notes screen', async () => {
  await mountReady()
  useNavigationStore().openNoteId = 'any-note'

  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', ctrlKey: true, shiftKey: true }))

  expect(useEditorStore().focusMode).toBe(true)
})

test('a phone keeps a one-row header: the account and the language are behind its menu', async () => {
  stubScreen(390)
  const page = await mountReady()

  expect(page.findAll('header')).toHaveLength(1)
  expect(page.find('header').text()).not.toContain('Signed in as')
  expect(page.find('header select').exists()).toBe(false)
  expect(page.find('header [data-testid="account-menu"]').exists()).toBe(true)
})

test.each([390, 1280])('signs out from the account menu, %i px wide', async (width) => {
  stubScreen(width)
  const page = await mountReady()

  await chooseInAccountMenu(page, 'Sign out')

  expect(page.getComponent(LogoutDialog).props('open')).toBe(true)
})

const banner = (page: ReturnType<typeof mountPage>) => page.find('button[aria-label="Hide this message"]')

test('the e-mail banner of a phone is dismissed until the app opens again', async () => {
  stubScreen(390)
  useAuthStore().user = { ...user, emailVerified: false }
  const page = await mountReady()

  await banner(page).trigger('click')
  expect(banner(page).exists()).toBe(false)

  page.unmount()
  const reopened = await mountReady()
  expect(banner(reopened).exists()).toBe(true)
})

test('the e-mail banner of a phone leaves the room to the note list', async () => {
  stubScreen(390)
  useAuthStore().user = { ...user, emailVerified: false }
  const page = await mountReady()

  useNavigationStore().show({ kind: 'all' })

  await eventually(() => expect(banner(page).exists()).toBe(false))
})

test('a phone keeps its header on the settings page even in focus mode', async () => {
  stubScreen(390)
  const page = await mountReady()
  useEditorStore().toggleFocusMode()

  await router.push({ name: 'settings' })

  await eventually(() => expect(page.text()).toContain('Settings stub'))
  expect(page.find('header').exists()).toBe(true)
})

test('a desktop shows the sync status at the bottom of the sidebar, and only there', async () => {
  stubScreen(1280)
  const page = await mountReady()

  expect(page.find('[data-testid="sidebar-column"] [data-testid="sync-indicator"]').exists()).toBe(true)
  expect(page.findAll('[data-testid="sync-indicator"]')).toHaveLength(1)
  expect(page.find('header').exists()).toBe(false)
})

test('the sync status and the account move to the note list when the sidebar is folded', async () => {
  stubScreen(1280)
  const page = await mountReady()

  useLayoutStore().toggle('sidebar')

  await eventually(() =>
    expect(page.find('[data-testid="list-column"] [data-testid="account-menu"]').exists()).toBe(true)
  )
  expect(page.findAll('[data-testid="account-menu"]')).toHaveLength(1)
  expect(page.findAll('[data-testid="sync-announcement"]')).toHaveLength(1)
})

test('a phone keeps the sync status in the header on the sidebar step', async () => {
  stubScreen(390)
  const page = await mountReady()

  expect(page.find('header [data-testid="sync-status"]').exists()).toBe(true)
  expect(page.findAll('[data-testid="sync-announcement"]')).toHaveLength(1)
})

test('takes the header, skip link and banners out of the page during a presentation', async () => {
  useAuthStore().user = { ...user, emailVerified: false }
  const page = await mountReady()

  await router.push({ name: 'present', params: { id: 'n1' } })

  await eventually(() => expect(page.text()).toContain('Presentation stub'))
  expect(page.find('header').exists()).toBe(false)
  expect(page.text()).not.toContain('Sign out')
  expect(page.find('a[href="#main-content"]').exists()).toBe(false)
  expect(page.text()).not.toContain('alice@example.test')
})

test('without an alert, their block holds only placeholders, so that `empty:hidden` applies', async () => {
  const page = await mountReady()

  const nodes = [...page.get('[data-testid="app-alerts"]').element.childNodes]

  expect(nodes.every((node) => node.nodeType === Node.COMMENT_NODE)).toBe(true)
})

test('asks for a reload once a newer version took the notes over', async () => {
  const page = mountPage()
  await eventually(() => expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(true))

  useLibraryStore().outdated = true
  await flushPromises()

  expect(page.get('[data-testid="library-error"]').text()).toContain('updated in another tab')
  expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(false)
})
