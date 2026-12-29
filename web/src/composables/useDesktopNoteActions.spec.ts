import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defineComponent } from 'vue'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, type Router } from 'vue-router'
import { cleanUpLibraryTest, startLibraryWithInbox, testPlugins } from '@/test/components'
import type { DesktopWindows } from '@/helpers/desktop_window'
import { NOTE_WINDOW_ROUTE } from '@/helpers/note_window'
import { PRESENTATION_ROUTE } from '@/helpers/presentation'
import { useLibraryStore } from '@/stores/library'
import { useDesktopNoteActions } from './useDesktopNoteActions'

let router: Router
const openNote = vi.fn(async () => undefined)
const windows = { openNote } as unknown as DesktopWindows

beforeEach(async () => {
  await startLibraryWithInbox()
  const component = { render: () => null }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component },
      { path: '/present/:id', name: PRESENTATION_ROUTE, component },
      { path: '/note-window/:id', name: NOTE_WINDOW_ROUTE, component },
    ],
  })
  await router.push('/')
})
afterEach(async () => {
  openNote.mockClear()
  await cleanUpLibraryTest()
})

function actionsWith(native: DesktopWindows | null) {
  let actions!: ReturnType<typeof useDesktopNoteActions>
  mount(
    defineComponent({
      setup() {
        actions = useDesktopNoteActions(native)
        return () => null
      },
    }),
    { global: { plugins: [...testPlugins(), router] } }
  )
  return actions
}

test('are offered in the main window of the desktop app only', async () => {
  expect(actionsWith(null).areOffered()).toBe(false)
  expect(actionsWith(windows).areOffered()).toBe(true)

  await router.push({ name: NOTE_WINDOW_ROUTE, params: { id: 'n1' } })

  expect(actionsWith(windows).areOffered()).toBe(false)
})

test('save the draft before the note is presented', async () => {
  const flush = vi.spyOn(useLibraryStore(), 'flushPending')

  await actionsWith(windows).presentNote('n1')

  expect(flush).toHaveBeenCalledOnce()
  expect(router.currentRoute.value.fullPath).toBe('/present/n1')
})

test('save the draft before the note opens in its own window', async () => {
  const flush = vi.spyOn(useLibraryStore(), 'flushPending')

  await actionsWith(windows).openInWindow('n1')

  expect(flush).toHaveBeenCalledOnce()
  expect(openNote).toHaveBeenCalledWith('n1')
})
