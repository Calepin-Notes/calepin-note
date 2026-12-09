import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { computed, defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { createRouter, createWebHistory, type Router } from 'vue-router'
import { cleanUpLibraryTest, startLibraryWithInbox, testPlugins } from '@/test/components'
import { eventually } from '@/test/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { usePhoneStack } from './usePhoneStack'

let router: Router
let inboxId: string
const phone = ref(true)

beforeEach(async () => {
  inboxId = await startLibraryWithInbox()
  phone.value = true
  window.history.replaceState(null, '', '/')
  router = createRouter({
    history: createWebHistory(),
    routes: [{ path: '/', name: 'home', component: { render: () => null } }],
  })
  await router.push('/')
  await router.isReady()
})
afterEach(async () => {
  vi.restoreAllMocks()
  await cleanUpLibraryTest()
})

function mountStack() {
  let stack: ReturnType<typeof usePhoneStack> | null = null
  const Host = defineComponent({
    setup() {
      stack = usePhoneStack(computed(() => phone.value))
      return () => h('div')
    },
  })
  const wrapper = mount(Host, { global: { plugins: [...testPlugins(), router] } })
  if (!stack) throw new Error('not mounted')
  return { stack: stack as ReturnType<typeof usePhoneStack>, wrapper }
}

async function createNote(): Promise<string> {
  const notes = useNotesStore()
  const note = await notes.create(inboxId)
  await eventually(() => expect(notes.byId.has(note.id)).toBe(true))
  return note.id
}

/** Lets the router settle after a push, a replace or a history step. */
async function settle(): Promise<void> {
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 0))
  await flushPromises()
}

test('starts on the sidebar', () => {
  const { stack, wrapper } = mountStack()

  expect(stack.pane.value).toBe('sidebar')
  wrapper.unmount()
})

test('goes to the list when a view is chosen', async () => {
  const { stack, wrapper } = mountStack()

  useNavigationStore().show({ kind: 'trash' })
  await settle()

  expect(router.currentRoute.value.query.pane).toBe('list')
  expect(stack.pane.value).toBe('list')
  wrapper.unmount()
})

test('goes to the editor when a note is opened, the same one again included', async () => {
  const id = await createNote()
  const navigation = useNavigationStore()
  navigation.open(id)
  const { stack, wrapper } = mountStack()

  navigation.open(id)
  await settle()

  expect(stack.pane.value).toBe('editor')
  wrapper.unmount()
})

test('each step is a history entry: the browser back goes down the stack', async () => {
  const id = await createNote()
  const navigation = useNavigationStore()
  const { stack, wrapper } = mountStack()
  navigation.show({ kind: 'all' })
  await settle()
  navigation.open(id)
  await settle()

  router.back()
  await eventually(() => expect(stack.pane.value).toBe('list'))
  router.back()
  await eventually(() => expect(stack.pane.value).toBe('sidebar'))
  wrapper.unmount()
})

test('the back button goes back in history to the step below', async () => {
  const id = await createNote()
  const navigation = useNavigationStore()
  const { stack, wrapper } = mountStack()
  navigation.show({ kind: 'all' })
  await settle()
  navigation.open(id)
  await settle()
  const back = vi.spyOn(router, 'back')

  await stack.back()

  expect(back).toHaveBeenCalled()
  await eventually(() => expect(stack.pane.value).toBe('list'))
  wrapper.unmount()
})

test('the back button replaces the entry when the step below is not in history', async () => {
  // Opened straight on the list (a reload): nothing below it in history.
  window.history.replaceState(null, '', '/?pane=list')
  router = createRouter({
    history: createWebHistory(),
    routes: [{ path: '/', name: 'home', component: { render: () => null } }],
  })
  await router.push('/?pane=list')
  await router.isReady()
  const { stack, wrapper } = mountStack()
  const replace = vi.spyOn(router, 'replace')

  await stack.back()

  expect(replace).toHaveBeenCalledWith({ query: {} })
  await eventually(() => expect(stack.pane.value).toBe('sidebar'))
  wrapper.unmount()
})

test('shows the list for an editor step without an open note', async () => {
  await router.push({ query: { pane: 'editor' } })

  const { stack, wrapper } = mountStack()

  expect(stack.pane.value).toBe('list')
  wrapper.unmount()
})

test('choosing a view from the editor goes back to the list entry', async () => {
  const id = await createNote()
  const navigation = useNavigationStore()
  const { stack, wrapper } = mountStack()
  navigation.show({ kind: 'all' })
  await settle()
  navigation.open(id)
  await settle()
  const back = vi.spyOn(router, 'back')

  navigation.show({ kind: 'trash' })
  await settle()

  expect(back).toHaveBeenCalled()
  await eventually(() => expect(stack.pane.value).toBe('list'))
  wrapper.unmount()
})

test('leaves the URL alone on larger screens', async () => {
  phone.value = false
  const id = await createNote()
  const { wrapper } = mountStack()

  useNavigationStore().show({ kind: 'trash' })
  useNavigationStore().open(id)
  await settle()

  expect(router.currentRoute.value.query).toEqual({})
  wrapper.unmount()
})
