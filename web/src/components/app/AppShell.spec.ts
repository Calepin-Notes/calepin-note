import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { cleanUpLibraryTest, startLibraryWithInbox, testPlugins } from '@/test/components'
import { eventually } from '@/test/library'
import { stubScreen } from '@/test/media'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useTemplatesStore } from '@/stores/templates'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import { newAccount } from '@/test/onboarding'
import { useAuthStore } from '@/stores/auth'
import { useOnboardingStore } from '@/stores/onboarding'
import { useTourStore } from '@/stores/tour'
import AppShell from './AppShell.vue'

let inboxId: string
let router: Router
const mounted: VueWrapper[] = []

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings', name: 'settings', component: { render: () => null } },
      { path: '/stats', name: 'stats', component: { render: () => null } },
      { path: '/help', name: 'help', component: { render: () => null } },
    ],
  })
  await router.push('/')
})
afterEach(async () => {
  mounted.splice(0).map((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await cleanUpLibraryTest()
})

function mountWithStores(component: typeof AppShell): VueWrapper {
  const wrapper = mount(component, {
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  }) as VueWrapper
  mounted.push(wrapper)
  return wrapper
}

test('shows the three columns by default', () => {
  const wrapper = mountWithStores(AppShell)

  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(true)
  expect(wrapper.find('[data-testid="list-column"]').exists()).toBe(true)
  expect(wrapper.find('main[aria-label="Note"]').exists()).toBe(true)
})

test('hides the sidebar', async () => {
  const wrapper = mountWithStores(AppShell)

  await wrapper.get('button[aria-label="Hide sidebar"]').trigger('click')

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(true)
  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(false)
  expect(wrapper.find('[role="separator"][aria-label="Resize sidebar"]').exists()).toBe(false)
})

test('shows the sidebar again', async () => {
  useLayoutStore().toggle('sidebar')
  const wrapper = mountWithStores(AppShell)

  await wrapper.get('button[aria-label="Show sidebar"]').trigger('click')

  expect(useLayoutStore().columns.sidebar.collapsed).toBe(false)
  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(true)
})

test('hides the note list', async () => {
  const wrapper = mountWithStores(AppShell)

  await wrapper.get('button[aria-label="Hide note list"]').trigger('click')

  expect(useLayoutStore().columns.list.collapsed).toBe(true)
  expect(wrapper.find('[data-testid="list-column"]').exists()).toBe(false)
})

test('shows the note list again', async () => {
  useLayoutStore().toggle('list')
  const wrapper = mountWithStores(AppShell)

  await wrapper.get('button[aria-label="Show note list"]').trigger('click')

  expect(useLayoutStore().columns.list.collapsed).toBe(false)
  expect(wrapper.find('[data-testid="list-column"]').exists()).toBe(true)
})

test('resizes the sidebar from its separator', async () => {
  const wrapper = mountWithStores(AppShell)
  const before = useLayoutStore().columns.sidebar.width

  await wrapper
    .get('[role="separator"][aria-label="Resize sidebar"]')
    .trigger('keydown', { key: 'ArrowRight' })

  expect(useLayoutStore().columns.sidebar.width).toBeGreaterThan(before)
})

test('distraction-free mode hides the sidebar and the list, then brings them back', async () => {
  const wrapper = mountWithStores(AppShell)

  useEditorStore().toggleFocusMode()
  await wrapper.vm.$nextTick()
  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="list-column"]').exists()).toBe(false)
  expect(useLayoutStore().columns.sidebar.collapsed).toBe(false)

  useEditorStore().toggleFocusMode()
  await wrapper.vm.$nextTick()
  expect(wrapper.find('[data-testid="sidebar-column"]').exists()).toBe(true)
})

test('closes the template picker when the notes screen goes away', () => {
  const wrapper = mountWithStores(AppShell)
  useTemplatesStore().openPicker()

  mounted.splice(mounted.indexOf(wrapper), 1)
  wrapper.unmount()

  expect(useTemplatesStore().pickerOpen).toBe(false)
})

function columns(wrapper: VueWrapper) {
  return {
    sidebar: wrapper.find('[data-testid="sidebar-column"]').exists(),
    list: wrapper.find('[data-testid="list-column"]').exists(),
    editor: wrapper.find('[data-testid="editor-column"]').exists(),
  }
}

test('a phone shows the sidebar alone at first, without resizers', () => {
  stubScreen(390)

  const wrapper = mountWithStores(AppShell)

  expect(columns(wrapper)).toEqual({ sidebar: true, list: false, editor: false })
  expect(wrapper.find('[role="separator"]').exists()).toBe(false)
})

test('a phone goes from the sidebar to the list, then to the editor', async () => {
  stubScreen(390)
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await eventually(() => expect(notes.byId.has(note.id)).toBe(true))
  const wrapper = mountWithStores(AppShell)

  useNavigationStore().show({ kind: 'all' })
  await flushPromises()
  expect(columns(wrapper)).toEqual({ sidebar: false, list: true, editor: false })
  expect(wrapper.find('button[aria-label="Back to notebooks"]').exists()).toBe(true)

  useNavigationStore().open(note.id)
  await eventually(() => expect(useNavigationStore().openNote?.id).toBe(note.id))
  await flushPromises()
  expect(columns(wrapper)).toEqual({ sidebar: false, list: false, editor: true })
  expect(router.currentRoute.value.query.pane).toBe('editor')
})

test('the back button of a phone list returns to the sidebar', async () => {
  stubScreen(390)
  const wrapper = mountWithStores(AppShell)
  useNavigationStore().show({ kind: 'all' })
  await flushPromises()

  await wrapper.get('button[aria-label="Back to notebooks"]').trigger('click')
  await flushPromises()

  expect(columns(wrapper)).toEqual({ sidebar: true, list: false, editor: false })
})

test('a phone keeps its back button in distraction-free mode', async () => {
  stubScreen(390)
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await eventually(() => expect(notes.byId.has(note.id)).toBe(true))
  const wrapper = mountWithStores(AppShell)
  useNavigationStore().open(note.id)
  await eventually(() => expect(useNavigationStore().openNote?.id).toBe(note.id))
  await flushPromises()

  useEditorStore().toggleFocusMode()
  await flushPromises()

  expect(wrapper.find('button[aria-label="Back to notes"]').exists()).toBe(true)
})

test('a phone leaves distraction-free mode when it goes back from the editor', async () => {
  stubScreen(390)
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await eventually(() => expect(notes.byId.has(note.id)).toBe(true))
  const wrapper = mountWithStores(AppShell)
  useNavigationStore().open(note.id)
  await eventually(() => expect(useNavigationStore().openNote?.id).toBe(note.id))
  await flushPromises()
  useEditorStore().toggleFocusMode()
  await flushPromises()

  await wrapper.get('button[aria-label="Back to notes"]').trigger('click')
  await flushPromises()

  expect(columns(wrapper)).toEqual({ sidebar: false, list: true, editor: false })
  expect(useEditorStore().focusMode).toBe(false)
})

test('a phone never turns distraction-free mode on away from the editor', async () => {
  stubScreen(390)
  mountWithStores(AppShell)

  useEditorStore().toggleFocusMode()
  await flushPromises()

  expect(useEditorStore().focusMode).toBe(false)
})

test('a tablet shows the columns side by side, the sidebar folded at first', () => {
  stubScreen(820)

  const wrapper = mountWithStores(AppShell)

  expect(columns(wrapper)).toEqual({ sidebar: false, list: true, editor: true })
  expect(wrapper.find('button[aria-label="Show sidebar"]').exists()).toBe(true)
})

test('a phone on the list goes to the editor when a heading of the open note is revealed', async () => {
  stubScreen(390)
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await notes.update(note.id, { body: '# Plan' })
  const navigation = useNavigationStore()
  navigation.open(note.id)
  await eventually(() => expect(navigation.openNote?.id).toBe(note.id))
  const wrapper = mountWithStores(AppShell)
  await router.replace({ query: { pane: 'list' } })
  await flushPromises()
  expect(columns(wrapper)).toEqual({ sidebar: false, list: true, editor: false })

  useEditorStore().revealLine(note.id, 1)
  await flushPromises()

  expect(columns(wrapper)).toEqual({ sidebar: false, list: false, editor: true })
  expect(router.currentRoute.value.query.pane).toBe('editor')
})

test('a phone on the list goes to the editor when going back to the previous note', async () => {
  stubScreen(390)
  const editor = useEditorStore()
  const notes = useNotesStore()
  const first = await notes.create(inboxId)
  const second = await notes.create(inboxId)
  const navigation = useNavigationStore()
  navigation.open(first.id)
  await eventually(() => expect(navigation.openNote?.id).toBe(first.id))
  navigation.open(second.id)
  await eventually(() => expect(navigation.openNote?.id).toBe(second.id))
  const wrapper = mountWithStores(AppShell)
  await router.replace({ query: { pane: 'list' } })
  await flushPromises()
  expect(columns(wrapper)).toEqual({ sidebar: false, list: true, editor: false })

  editor.goBack()
  await eventually(() => expect(navigation.openNote?.id).toBe(first.id))
  await flushPromises()

  expect(columns(wrapper)).toEqual({ sidebar: false, list: false, editor: true })
  expect(router.currentRoute.value.query.pane).toBe('editor')
})

test('makes the note the main content side by side', () => {
  const wrapper = mountWithStores(AppShell)

  const main = wrapper.get('main')
  expect(main.attributes()).toMatchObject({
    id: 'main-content',
    'data-testid': 'editor-column',
    tabindex: '-1',
  })
  expect(wrapper.findAll('main, #main-content')).toHaveLength(1)
  expect(wrapper.findAll('h1')).toHaveLength(1)
})

test('marks the step shown as the main content on a phone', () => {
  stubScreen(390)

  const wrapper = mountWithStores(AppShell)

  expect(wrapper.get('main#main-content').attributes('data-testid')).toBe('sidebar-column')
  expect(wrapper.findAll('main')).toHaveLength(1)
  expect(wrapper.findAll('h1').map((title) => title.text())).toEqual(['Calepin Notes'])
})

test('opens the first-launch assistant on the first entry of a new account', async () => {
  vi.spyOn(authApi, 'me').mockResolvedValue(newAccount())
  vi.spyOn(accountApi, 'update').mockResolvedValue(newAccount())
  await useAuthStore().load()

  const wrapper = mountWithStores(AppShell)
  await flushPromises()

  expect(useOnboardingStore().open).toBe(true)
  expect(wrapper.get('[data-testid="onboarding-wizard"] h2').text()).toBe('Welcome to Calepin Notes')
  vi.restoreAllMocks()
})

test('leaves an account that completed the assistant alone', async () => {
  vi.spyOn(authApi, 'me').mockResolvedValue(newAccount({ onboardingCompleted: true }))
  vi.spyOn(accountApi, 'update').mockResolvedValue(newAccount({ onboardingCompleted: true }))
  await useAuthStore().load()

  const wrapper = mountWithStores(AppShell)
  await flushPromises()

  expect(useOnboardingStore().open).toBe(false)
  expect(wrapper.find('[data-testid="onboarding-wizard"] h2').exists()).toBe(false)
  vi.restoreAllMocks()
})

test('runs the tour over the notes screen, anchored on its controls', async () => {
  const wrapper = mountWithStores(AppShell)

  useTourStore().start('wide')
  await flushPromises()

  expect(wrapper.get('[data-testid="app-tour"] h2').text()).toBe('New note')
  const anchors = ['new-note', 'new-notebook', 'search', 'statuses', 'tags', 'sync', 'settings']
  expect(anchors.filter((name) => !wrapper.find(`[data-tour="${name}"]`).exists())).toEqual([])
})

const floatingButton = (wrapper: VueWrapper) => wrapper.find('button[data-testid="new-note"].absolute')

test('a phone floats the new note button over the notebooks and the list, not over the note', async () => {
  stubScreen(390)
  const wrapper = mountWithStores(AppShell)
  expect(floatingButton(wrapper).exists()).toBe(true)

  await floatingButton(wrapper).trigger('click')

  await eventually(() => expect(columns(wrapper).editor).toBe(true))
  expect(floatingButton(wrapper).exists()).toBe(false)
})

test('a phone has no new note button in the trash', async () => {
  stubScreen(390)
  const wrapper = mountWithStores(AppShell)

  useNavigationStore().show({ kind: 'trash' })

  await eventually(() => expect(floatingButton(wrapper).exists()).toBe(false))
})

test('a wide screen has no floating button', () => {
  expect(floatingButton(mountWithStores(AppShell)).exists()).toBe(false)
})

test('the account menu is in the first column shown, and hidden with the columns in distraction-free mode', async () => {
  stubScreen(1280)
  const wrapper = mountWithStores(AppShell)
  const places = () =>
    ['sidebar-column', 'list-column', 'editor-column'].filter((column) =>
      wrapper.find(`[data-testid="${column}"] [data-testid="account-menu"]`).exists()
    )
  expect(places()).toEqual(['sidebar-column'])

  useLayoutStore().toggle('sidebar')
  await flushPromises()
  expect(places()).toEqual(['list-column'])

  useLayoutStore().toggle('list')
  await flushPromises()
  expect(places()).toEqual(['editor-column'])

  useEditorStore().focusMode = true
  await flushPromises()
  expect(places()).toEqual([])
})

test('the button of the note list is in the editor header, and away in distraction-free mode', async () => {
  stubScreen(1280)
  const note = await useNotesStore().create(inboxId)
  useNavigationStore().openNoteId = note.id
  const wrapper = mountWithStores(AppShell)
  const button = () => wrapper.find('[data-testid="editor-header"] button[aria-label="Hide note list"]')
  await eventually(() => expect(button().exists()).toBe(true))

  useEditorStore().focusMode = true
  await flushPromises()

  expect(button().exists()).toBe(false)
})

test('a narrow desktop window shows two columns: the view chosen in the sidebar brings the list back', async () => {
  vi.stubEnv('MODE', 'desktop')
  stubScreen(700)
  const wrapper = mountWithStores(AppShell)
  expect(columns(wrapper)).toEqual({ sidebar: false, list: true, editor: true })

  await wrapper.get('button[aria-label="Show sidebar"]').trigger('click')
  expect(columns(wrapper)).toEqual({ sidebar: true, list: false, editor: true })

  useNavigationStore().show({ kind: 'all' })
  await flushPromises()
  expect(columns(wrapper)).toEqual({ sidebar: false, list: true, editor: true })
})

test('a narrow desktop window narrows the list to keep room for the note', () => {
  vi.stubEnv('MODE', 'desktop')
  vi.stubGlobal('innerWidth', 600)
  stubScreen(600)
  useLayoutStore().resize('list', 500)

  const wrapper = mountWithStores(AppShell)

  const separator = wrapper.get('[role="separator"][aria-label="Resize note list"]')
  expect(separator.attributes('aria-valuenow')).toBe('260')
  expect(separator.attributes('aria-valuemax')).toBe('260')
  expect(useLayoutStore().columns.list.width).toBe(500)
})

test('in a narrow desktop window, the focus follows the column that takes the place of the other', async () => {
  vi.stubEnv('MODE', 'desktop')
  stubScreen(700)
  const wrapper = mountWithStores(AppShell)
  const focused = () => document.activeElement?.getAttribute('data-testid')

  const show = wrapper.get<HTMLElement>('button[aria-label="Show sidebar"]')
  show.element.focus()
  await show.trigger('click')
  expect(focused()).toBe('sidebar-column')

  useNavigationStore().show({ kind: 'all' })
  // The sidebar had the focus: it leaves with it, for the list and not the note.
  await flushPromises()
  expect(focused()).toBe('list-column')
})
