// Loaded first: the test database installs fake-indexeddb before Dexie is imported.
import { TEST_USER_ID } from '@/db/test_database'
import { defineComponent, h, type Component, type Plugin } from 'vue'
import { getActivePinia } from 'pinia'
import { expect } from 'vitest'
import { mount, RouterLinkStub, type DOMWrapper, type VueWrapper } from '@vue/test-utils'
import type { Note, Tag } from '@calepin/shared'
import type { ConflictEntry } from '@/db/database'
import { buildNote, buildTag } from '@/helpers/entities'
import { noteSummary, type NoteSummary } from '@/helpers/note_summary'
import { useLibraryStore } from '@/stores/library'
import { useNotebooksStore } from '@/stores/notebooks'
import { eventually, startTestLibrary } from './library'
import { signOutKey } from '@/composables/useSignOut'
import { testI18n } from './i18n'

/**
 * Started library with its default notebook ("Inbox"); returns its id.
 */
export async function startLibraryWithInbox(): Promise<string> {
  await startTestLibrary()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  return notebooks.defaultNotebook?.id ?? ''
}

const mounted: VueWrapper[] = []

function track(wrapper: VueWrapper): VueWrapper {
  mounted.push(wrapper)
  return wrapper
}

/**
 * Unmounts what the test mounted (flushing pending saves), then stops the library.
 */
export function cleanUpLibraryTest(): Promise<void> {
  mounted.splice(0).map((wrapper) => wrapper.unmount())
  return useLibraryStore().stop()
}

/**
 * What the signed-in layout gives its pages: the way to sign out.
 */
const signedInLayout: Plugin = { install: (app) => app.provide(signOutKey, () => undefined) }

/**
 * Plugins of a component test: English i18n, the active (test) Pinia and
 * what the signed-in layout provides.
 */
export function testPlugins() {
  const pinia = getActivePinia()
  return [testI18n(), signedInLayout, ...(pinia ? [pinia] : [])]
}

/**
 * Mounts a component with i18n and the active Pinia, attached to the document.
 * No router: links are stubs.
 */
export function mountWithStores<C extends Component>(
  component: C,
  props: Record<string, unknown> = {}
): VueWrapper {
  return track(
    mount(component as Component, {
      props,
      global: { plugins: testPlugins(), stubs: { RouterLink: RouterLinkStub } },
      attachTo: document.body,
    }) as VueWrapper
  )
}

/**
 * Runs a composable inside a mounted component; returns its result and the wrapper.
 */
export function withSetup<T>(composable: () => T): { result: T; wrapper: VueWrapper } {
  let result: T | undefined
  const Host = defineComponent({
    setup() {
      result = composable()
      return () => h('div')
    },
  })
  const wrapper = track(mount(Host, { global: { plugins: testPlugins() }, attachTo: document.body }))
  return { result: result as T, wrapper }
}

/**
 * Button whose visible text is exactly `text`; fails the test when absent.
 */
export function buttonByText(wrapper: VueWrapper, text: string): DOMWrapper<HTMLButtonElement> {
  const button = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  if (!button) throw new Error(`No button with text "${text}"`)
  return button as DOMWrapper<HTMLButtonElement>
}

/**
 * Detached note for prop-driven components.
 */
export function noteFixture(overrides: Partial<Note> = {}): Note {
  return {
    ...buildNote(
      { userId: TEST_USER_ID, id: 'note-1', now: '2026-01-15T10:00:00.000Z' },
      { notebookId: 'nb-1' }
    ),
    ...overrides,
  }
}

/**
 * Summary (list row) of a detached note: `body` sets its excerpt.
 */
export function summaryFixture(overrides: Partial<Note> = {}): NoteSummary {
  return noteSummary(noteFixture(overrides))
}

/**
 * Detached tag for prop-driven components.
 */
export function tagFixture(overrides: Partial<Tag> = {}): Tag {
  return {
    ...buildTag({ userId: TEST_USER_ID, id: 'tag-1', now: '2026-01-15T10:00:00.000Z' }, 'idea', 'mint'),
    ...overrides,
  }
}

/**
 * Button with exactly `text` inside an open dialog.
 */
export function dialogButton(wrapper: VueWrapper, text: string): DOMWrapper<HTMLButtonElement> {
  const button = wrapper.findAll('dialog button').find((candidate) => candidate.text() === text)
  if (!button) throw new Error(`No dialog button with text "${text}"`)
  return button as DOMWrapper<HTMLButtonElement>
}

/**
 * Unresolved conflict whose copy is `copyId` (original `original-1` by default).
 */
export function conflictFixture(copyId: string, originalId = 'original-1'): ConflictEntry {
  return {
    id: `conflict-${copyId}`,
    entity: 'notes',
    entity_id: originalId,
    copy_id: copyId,
    created_at: '2026-12-08T10:00:00.000Z',
  }
}
