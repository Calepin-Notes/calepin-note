import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import {
  cleanUpLibraryTest,
  conflictFixture,
  mountWithStores,
  startLibraryWithInbox,
  testPlugins,
} from '@/test/components'
import { eventually } from '@/test/library'
import { stubScreen } from '@/test/media'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useSyncStore } from '@/stores/sync'
import AppSidebar from './AppSidebar.vue'

let inboxId: string
let workId: string

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  workId = (await useNotebooksStore().create({ name: 'Work', parentId: null })).id
  await eventually(() => expect(useNotebooksStore().all).toHaveLength(2))
})
afterEach(cleanUpLibraryTest)

function sidebarEntry(wrapper: ReturnType<typeof mountWithStores>, label: string) {
  const entry = wrapper.findAll('button').find((button) => button.text().startsWith(label))
  if (!entry) throw new Error(`No entry ${label}`)
  return entry
}

test('has no workspace banner outside a workspace', () => {
  const wrapper = mountWithStores(AppSidebar)

  expect(wrapper.find('[data-testid="workspace-banner"]').exists()).toBe(false)
})

test('shows the workspace banner inside a workspace', () => {
  useNavigationStore().enterWorkspace(workId)

  const wrapper = mountWithStores(AppSidebar)

  expect(wrapper.get('[data-testid="workspace-banner"]').text()).toContain('Work')
})

test('leaving the workspace hides the banner and shows all notes', async () => {
  const navigation = useNavigationStore()
  navigation.enterWorkspace(workId)
  const wrapper = mountWithStores(AppSidebar)

  await wrapper.get('button[aria-label="Leave workspace"]').trigger('click')

  expect(navigation.workspaceId).toBeNull()
  expect(navigation.view).toEqual({ kind: 'all' })
  expect(wrapper.find('[data-testid="workspace-banner"]').exists()).toBe(false)
})

test('counts all notes and trashed notes', async () => {
  const notes = useNotesStore()
  await notes.create(inboxId)
  await notes.trash([(await notes.create(inboxId)).id])

  const wrapper = mountWithStores(AppSidebar)

  await eventually(() => expect(sidebarEntry(wrapper, 'All notes').get('.sr-only').text()).toBe('1 note'))
  expect(sidebarEntry(wrapper, 'Trash').get('.sr-only').text()).toBe('1 note')
})

test('selecting Trash shows the trash', async () => {
  const wrapper = mountWithStores(AppSidebar)

  await sidebarEntry(wrapper, 'Trash').trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'trash' })
  expect(sidebarEntry(wrapper, 'Trash').attributes('aria-current')).toBe('page')
})

test('selecting All notes leaves another view', async () => {
  useNavigationStore().show({ kind: 'trash' })
  const wrapper = mountWithStores(AppSidebar)

  await sidebarEntry(wrapper, 'All notes').trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'all' })
})

test('hides the conflicts entry without conflicts', () => {
  const wrapper = mountWithStores(AppSidebar)

  expect(wrapper.findAll('button').some((button) => button.text().startsWith('Conflicts'))).toBe(false)
})

test('shows unresolved conflicts and opens their list', async () => {
  const copy = await useNotesStore().create(inboxId)
  useSyncStore().conflicts = [conflictFixture(copy.id)]
  const wrapper = mountWithStores(AppSidebar)

  await eventually(() => expect(sidebarEntry(wrapper, 'Conflicts').get('.sr-only').text()).toBe('1 note'))
  await sidebarEntry(wrapper, 'Conflicts').trigger('click')

  expect(useNavigationStore().view).toEqual({ kind: 'conflicts' })
})

test('links to the settings page', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings/:tab', name: 'settings', component: { render: () => null } },
      { path: '/stats', name: 'stats', component: { render: () => null } },
      { path: '/help', name: 'help', component: { render: () => null } },
    ],
  })
  const wrapper = mount(AppSidebar, { global: { plugins: [...testPlugins(), router] } })

  const link = wrapper.findAll('a').find((anchor) => anchor.text() === 'Settings')
  await link?.trigger('click')

  expect(link?.attributes('href')).toBe('/settings/account')
  await eventually(() => expect(router.currentRoute.value.name).toBe('settings'))
  wrapper.unmount()
})

function routerWithSettings() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings/:tab', name: 'settings', component: { render: () => null } },
      { path: '/stats', name: 'stats', component: { render: () => null } },
      { path: '/help', name: 'help', component: { render: () => null } },
    ],
  })
}

test('links to the activity statistics', async () => {
  const router = routerWithSettings()
  const wrapper = mount(AppSidebar, { global: { plugins: [...testPlugins(), router] } })

  const link = wrapper.get('[data-testid="sidebar-stats"]')
  await link.trigger('click')

  expect(link.text()).toBe('Statistics')
  expect(link.attributes('href')).toBe('/stats')
  await eventually(() => expect(router.currentRoute.value.name).toBe('stats'))
  wrapper.unmount()
})

test('links to the templates of the settings page', async () => {
  const router = routerWithSettings()
  const wrapper = mount(AppSidebar, { global: { plugins: [...testPlugins(), router] } })

  const link = wrapper.get('[data-testid="sidebar-templates"]')
  await link.trigger('click')

  expect(link.text()).toBe('Templates')
  expect(link.attributes('href')).toBe('/settings/notes#templates')
  await eventually(() => expect(router.currentRoute.value.hash).toBe('#templates'))
  wrapper.unmount()
})

test('holds the sync status on the notes screen of a desktop', async () => {
  stubScreen(1280)
  const router = routerWithSettings()
  await router.push('/')
  const wrapper = mount(AppSidebar, { global: { plugins: [...testPlugins(), router] } })

  expect(wrapper.find('[data-testid="sync-indicator"]').exists()).toBe(true)
  wrapper.unmount()
  vi.unstubAllGlobals()
})

test('leaves the sync status to the header on a phone', async () => {
  stubScreen(390)
  const router = routerWithSettings()
  await router.push('/')
  const wrapper = mount(AppSidebar, { global: { plugins: [...testPlugins(), router] } })

  expect(wrapper.find('[data-testid="sync-indicator"]').exists()).toBe(false)
  wrapper.unmount()
  vi.unstubAllGlobals()
})

test('links to the help page from its footer', async () => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings/:tab', name: 'settings', component: { render: () => null } },
      { path: '/stats', name: 'stats', component: { render: () => null } },
      { path: '/help', name: 'help', component: { render: () => null } },
    ],
  })
  const wrapper = mount(AppSidebar, { global: { plugins: [...testPlugins(), router] } })

  const link = wrapper.get('[data-testid="sidebar-help"]')

  expect(link.text()).toBe('Help')
  expect(link.attributes('href')).toBe('/help')
  expect(wrapper.get('[data-tour="settings"]').text()).toBe('Settings')
  wrapper.unmount()
})
