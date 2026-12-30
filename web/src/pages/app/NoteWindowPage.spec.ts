import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { AuthUser } from '@calepin/shared'
import { freshTestDatabase, TEST_USER_ID } from '@/db/test_database'
import { testI18n } from '@/test/i18n'
import { eventually } from '@/test/library'
import { startLibraryWithInbox } from '@/test/components'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useSyncStore } from '@/stores/sync'
import { syncApi } from '@/api/sync'
import { deviceTimeZone } from '@/helpers/time_zone'
import type { DesktopWindows } from '@/helpers/desktop_window'
import NoteWindowPage from './NoteWindowPage.vue'

vi.mock('@/api/realtime', () => ({ connectRealtime: () => ({ close: () => undefined }) }))

/** The native windows of the desktop app; `null` plays the web build. */
const native = vi.hoisted(() => ({ windows: null as DesktopWindows | null }))
vi.mock('@/helpers/desktop_window', () => ({ desktopWindows: () => native.windows }))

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

function fakeWindows(): DesktopWindows {
  return {
    openNote: vi.fn().mockResolvedValue(undefined),
    isMain: vi.fn().mockResolvedValue(false),
    setTitle: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  }
}

let wrapper: ReturnType<typeof mount> | null = null
let router: ReturnType<typeof createRouter>

beforeEach(async () => {
  localStorage.clear()
  setActivePinia(createPinia())
  await freshTestDatabase()
  useAuthStore().user = user
  native.windows = fakeWindows()
  vi.spyOn(syncApi, 'push').mockResolvedValue({ results: [] })
  vi.spyOn(syncApi, 'pull').mockResolvedValue({ changes: [], next_seq: 0, has_more: false })
})
afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  await useSyncStore().stop()
  await useLibraryStore().stop()
  vi.restoreAllMocks()
})

async function mountAt(path: string) {
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/note-window/:id?', name: 'note-window', component: NoteWindowPage },
      { path: '/login', name: 'login', component: { render: () => null } },
    ],
  })
  await router.push(path)
  wrapper = mount(
    { template: '<RouterView />' },
    { global: { plugins: [testI18n(), router] }, attachTo: document.body }
  )
  return wrapper
}

/** A note written by another window: the same local database, closed again. */
async function noteInDefaultNotebook(title: string): Promise<string> {
  const inboxId = await startLibraryWithInbox()
  const note = await useNotesStore().create(inboxId)
  await useNotesStore().update(note.id, { title })
  await useLibraryStore().stop()
  setActivePinia(createPinia())
  useAuthStore().user = user
  return note.id
}

test('shows the note of its route in the editor, without the list or the sidebar', async () => {
  const id = await noteInDefaultNotebook('Groceries')

  const page = await mountAt(`/note-window/${id}`)

  await eventually(() =>
    expect((page.get('[data-testid="note-panel"] input').element as HTMLInputElement).value).toBe('Groceries')
  )
  expect(page.find('[data-testid="sidebar-column"]').exists()).toBe(false)
  expect(page.find('[data-testid="list-column"]').exists()).toBe(false)
})

test('creates a new note in the default notebook and puts its id in the route', async () => {
  await mountAt('/note-window')

  await eventually(() => expect(router.currentRoute.value.params.id).toBeTruthy())
  const id = String(router.currentRoute.value.params.id)
  await eventually(() =>
    expect(useNotesStore().byId.get(id)?.notebook_id).toBe(useNotebooksStore().defaultNotebook?.id)
  )
})

test('titles the window after its note', async () => {
  const id = await noteInDefaultNotebook('Groceries')

  await mountAt(`/note-window/${id}`)

  await eventually(() => expect(native.windows?.setTitle).toHaveBeenCalledWith('Groceries'))
  expect(document.title).toBe('Groceries')
})

test('opens another note window with Ctrl/Cmd+Shift+N', async () => {
  const page = await mountAt('/note-window')
  await eventually(() => expect(page.find('[data-testid="note-panel"]').exists()).toBe(true))

  window.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'N', ctrlKey: true, shiftKey: true, cancelable: true })
  )
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'N', metaKey: true, shiftKey: true, cancelable: true })
  )

  await eventually(() => expect(native.windows?.openNote).toHaveBeenCalledOnce())
  await eventually(() => expect(useNotesStore().all).toHaveLength(2))
})

test('closes itself, its local session stopped, when another window signs out', async () => {
  const page = await mountAt('/note-window')
  await eventually(() => expect(page.find('[data-testid="note-panel"]').exists()).toBe(true))

  window.dispatchEvent(new StorageEvent('storage', { key: 'auth.user', newValue: null }))

  await eventually(() => expect(native.windows?.close).toHaveBeenCalledOnce())
  expect(useLibraryStore().ready).toBe(false)
})

test('goes to the login page on the web when the session ends elsewhere', async () => {
  native.windows = null
  const page = await mountAt('/note-window')
  await eventually(() => expect(page.find('[data-testid="note-panel"]').exists()).toBe(true))

  window.dispatchEvent(new StorageEvent('storage', { key: 'auth.user', newValue: null }))

  await eventually(() => expect(router.currentRoute.value.name).toBe('login'))
})

test('shows an error with a retry button when the library cannot be opened', async () => {
  vi.spyOn(useLibraryStore(), 'start').mockRejectedValueOnce(new Error('blocked'))

  const page = await mountAt('/note-window')
  await flushPromises()

  expect(page.find('[data-testid="library-error"]').exists()).toBe(true)
  expect(page.find('[data-testid="note-panel"]').exists()).toBe(false)
})

test('retrying opens the library and the new note', async () => {
  vi.spyOn(useLibraryStore(), 'start').mockRejectedValueOnce(new Error('blocked'))
  const page = await mountAt('/note-window')
  await flushPromises()

  await page
    .findAll('button')
    .find((candidate) => candidate.text() === 'Try again')
    ?.trigger('click')

  await eventually(() => expect(page.find('[data-testid="note-panel"]').exists()).toBe(true))
  expect(router.currentRoute.value.params.id).toBeTruthy()
})

test('asks for a reload once a newer version took the notes over', async () => {
  const page = await mountAt('/note-window')
  await eventually(() => expect(page.find('[data-testid="note-panel"]').exists()).toBe(true))

  useLibraryStore().outdated = true
  await flushPromises()

  expect(page.get('[data-testid="library-error"]').text()).toContain('updated in another tab')
  expect(page.find('[data-testid="note-panel"]').exists()).toBe(false)
})
