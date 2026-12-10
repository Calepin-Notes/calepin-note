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
    ],
  })
  await router.push('/')
})
afterEach(async () => {
  mounted.splice(0).map((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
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
  expect(wrapper.find('section[aria-label="Note"]').exists()).toBe(true)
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

test('marks the note list as the main content side by side', () => {
  const wrapper = mountWithStores(AppShell)

  expect(wrapper.get('#main-content').attributes('data-testid')).toBe('list-column')
  expect(wrapper.get('#main-content').attributes('tabindex')).toBe('-1')
  expect(wrapper.findAll('#main-content')).toHaveLength(1)
})

test('marks the editor as the main content once the list is hidden', async () => {
  useLayoutStore().toggle('list')
  const wrapper = mountWithStores(AppShell)
  await flushPromises()

  expect(wrapper.get('#main-content').attributes('data-testid')).toBe('editor-column')
})

test('marks the step shown as the main content on a phone', () => {
  stubScreen(390)

  const wrapper = mountWithStores(AppShell)

  expect(wrapper.get('#main-content').attributes('data-testid')).toBe('sidebar-column')
})
