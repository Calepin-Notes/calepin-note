import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { SharedNote } from '@calepin/shared'
import { TEST_USER_ID } from '@/db/test_database'
import { ApiError } from '@/api/errors'
import { sharesApi } from '@/api/shares'
import { useLocalDatabase } from '@/db/session'
import { dialogButton, testPlugins } from '@/test/components'
import { eventually, startTestLibrary } from '@/test/library'
import { useLibraryStore } from '@/stores/library'
import NoteShareDialog from './NoteShareDialog.vue'

const slug = 'AAAAAAAAAAAAAAAAAAAAAA'
const stored: SharedNote = {
  id: 's1',
  user_id: TEST_USER_ID,
  revision: 1,
  sync_seq: 3,
  created_at: '2026-12-10T10:00:00.000Z',
  updated_at: '2026-12-10T10:00:00.000Z',
  deleted_at: null,
  note_id: 'n1',
  public_slug: slug,
  revoked_at: null,
}

let wrapper: VueWrapper | null = null

beforeEach(async () => {
  vi.restoreAllMocks()
  await startTestLibrary()
})
afterEach(async () => {
  wrapper?.unmount()
  wrapper = null
  await useLibraryStore().stop()
})

function mountDialog(): VueWrapper {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { template: '<div />' } }],
  })
  wrapper = mount(NoteShareDialog, {
    props: { noteId: 'n1', open: true },
    global: { plugins: [...testPlugins(), router] },
    attachTo: document.body,
  })
  return wrapper
}

async function mountShared(): Promise<VueWrapper> {
  await useLocalDatabase().shared_notes.put(stored)
  const mounted = mountDialog()
  await eventually(() => expect(mounted.find('[data-testid="copyable-value"]').exists()).toBe(true))
  return mounted
}

function setOffline(): void {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  window.dispatchEvent(new Event('offline'))
}

test('explains what a public link is and offers to create one', () => {
  const dialog = mountDialog()

  expect(dialog.get('dialog h2').text()).toBe('Share this note')
  expect(dialog.text()).toContain('Anyone with the link can read this note')
  expect(dialog.find('[data-testid="copyable-value"]').exists()).toBe(false)
  expect(dialogButton(dialog, 'Create public link').element.disabled).toBe(false)
})

test('creates the link and shows it at once, from the local database', async () => {
  vi.spyOn(sharesApi, 'create').mockResolvedValue(stored)
  const dialog = mountDialog()

  await dialogButton(dialog, 'Create public link').trigger('click')

  await eventually(() =>
    expect(dialog.get('[data-testid="copyable-value"]').text()).toBe(`${window.location.origin}/s/${slug}`)
  )
  expect(await useLocalDatabase().shared_notes.count()).toBe(1)
  expect(dialog.get('[data-testid="share-dialog"]').attributes('data-shared')).toBe('true')
})

test('offers to copy the link and to open the public page in a new tab', async () => {
  const dialog = await mountShared()

  const open = dialog.get('dialog a')

  expect(dialog.find('button[aria-label="Copy: Public link"]').exists()).toBe(true)
  expect(open.text()).toBe('Open')
  expect(open.attributes('href')).toBe(`/s/${slug}`)
  expect(open.attributes('target')).toBe('_blank')
  expect(open.attributes('rel')).toBe('noopener')
})

test('revokes the link only after a confirmation', async () => {
  const revoke = vi.spyOn(sharesApi, 'revoke').mockResolvedValue()
  const dialog = await mountShared()

  await dialogButton(dialog, 'Revoke link').trigger('click')
  const askedBefore = revoke.mock.calls.length
  expect(dialog.text()).toContain('Revoke this link?')
  await dialogButton(dialog, 'Revoke').trigger('click')

  expect(askedBefore).toBe(0)
  await eventually(() => expect(dialog.find('[data-testid="copyable-value"]').exists()).toBe(false))
  expect(revoke).toHaveBeenCalledWith('n1', TEST_USER_ID)
  expect(dialogButton(dialog, 'Create public link').exists()).toBe(true)
})

test('cancelling the confirmation keeps the link', async () => {
  const revoke = vi.spyOn(sharesApi, 'revoke').mockResolvedValue()
  const dialog = await mountShared()

  await dialogButton(dialog, 'Revoke link').trigger('click')
  await dialogButton(dialog, 'Cancel').trigger('click')

  expect(revoke).not.toHaveBeenCalled()
  expect(dialog.find('[data-testid="copyable-value"]').exists()).toBe(true)
  expect(dialog.text()).not.toContain('Revoke this link?')
})

test('offline, creating a link is unavailable and says why', async () => {
  const create = vi.spyOn(sharesApi, 'create').mockResolvedValue(stored)
  setOffline()
  const dialog = mountDialog()

  await dialogButton(dialog, 'Create public link').trigger('click')

  expect(dialogButton(dialog, 'Create public link').element.disabled).toBe(true)
  expect(dialog.get('[data-testid="share-offline"]').text()).toContain('You are offline')
  expect(create).not.toHaveBeenCalled()
  expect(await useLocalDatabase().outbox.count()).toBe(0)
})

test('offline, the link stays shown but cannot be revoked', async () => {
  setOffline()
  const dialog = await mountShared()

  expect(dialog.get('[data-testid="copyable-value"]').text()).toContain(slug)
  expect(dialogButton(dialog, 'Revoke link').element.disabled).toBe(true)
})

test('tells when the server could not be reached and queues nothing', async () => {
  vi.spyOn(sharesApi, 'create').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const dialog = mountDialog()

  await dialogButton(dialog, 'Create public link').trigger('click')

  await eventually(() => expect(dialog.get('[role="alert"]').text()).toContain('could not be reached'))
  expect(await useLocalDatabase().outbox.count()).toBe(0)
  expect(await useLocalDatabase().shared_notes.count()).toBe(0)
})

test('tells when the server refused the request', async () => {
  vi.spyOn(sharesApi, 'create').mockRejectedValue(new ApiError(404, 'E_NOTE_NOT_FOUND'))
  const dialog = mountDialog()

  await dialogButton(dialog, 'Create public link').trigger('click')

  await eventually(() => expect(dialog.get('[role="alert"]').text()).toContain('The request failed'))
})

test('closing the dialog forgets the last failure', async () => {
  vi.spyOn(sharesApi, 'create').mockRejectedValue(new ApiError(500, 'E_UNKNOWN'))
  const dialog = mountDialog()
  await dialogButton(dialog, 'Create public link').trigger('click')
  await eventually(() => expect(dialog.find('[role="alert"]').exists()).toBe(true))

  await dialog.setProps({ open: false })
  await dialog.setProps({ open: true })

  expect(dialog.find('[role="alert"]').exists()).toBe(false)
})
