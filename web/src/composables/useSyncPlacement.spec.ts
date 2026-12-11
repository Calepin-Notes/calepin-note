import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { stubScreen } from '@/test/media'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useSyncPlacement } from './useSyncPlacement'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => vi.unstubAllGlobals())

async function placementAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: { render: () => null } },
      { path: '/settings', name: 'settings', component: { render: () => null } },
      { path: '/stats', name: 'stats', component: { render: () => null } },
      { path: '/help', name: 'help', component: { render: () => null } },
    ],
  })
  await router.push(path)
  let placement: ReturnType<typeof useSyncPlacement> | undefined
  const Host = defineComponent({
    setup() {
      placement = useSyncPlacement()
      return () => h('div')
    },
  })
  mount(Host, { global: { plugins: [router] } })
  if (!placement) throw new Error('Composable not set up')
  return placement.inSidebar
}

test('is in the sidebar on the notes screen of a desktop', async () => {
  stubScreen(1280)

  expect((await placementAt('/')).value).toBe(true)
})

test('is in the header on a phone', async () => {
  stubScreen(390)

  expect((await placementAt('/')).value).toBe(false)
})

test('is in the header on a page without a sidebar', async () => {
  stubScreen(1280)

  expect((await placementAt('/settings')).value).toBe(false)
})

test('follows the sidebar when it is folded and in distraction-free mode', async () => {
  stubScreen(1280)
  const inSidebar = await placementAt('/')

  useLayoutStore().toggle('sidebar')
  await nextTick()
  expect(inSidebar.value).toBe(false)
  useLayoutStore().toggle('sidebar')
  useEditorStore().focusMode = true
  await nextTick()

  expect(inSidebar.value).toBe(false)
})
