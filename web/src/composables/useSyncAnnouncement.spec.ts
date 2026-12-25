import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import type { SyncState } from '@/helpers/sync_status'
import { useSyncAnnouncement } from './useSyncAnnouncement'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

function setup(initial: SyncState = 'synced') {
  const state = ref<SyncState>(initial)
  const label = ref('Label')
  const trouble = ref('')
  return { state, label, trouble, announcement: useSyncAnnouncement(state, label, trouble, 1000) }
}

test('announces nothing for synced or pending changes', async () => {
  const { state, label, announcement } = setup()

  state.value = 'pending'
  label.value = '3 pending changes'
  await nextTick()
  vi.advanceTimersByTime(5000)

  expect(announcement.value).toBe('')
})

test('announces offline once it lasted the delay', async () => {
  const { state, label, announcement } = setup()

  state.value = 'offline'
  label.value = 'Offline'
  await nextTick()
  vi.advanceTimersByTime(999)
  expect(announcement.value).toBe('')
  vi.advanceTimersByTime(1)

  expect(announcement.value).toBe('Offline')
})

test('does not announce an error that cleared within the delay', async () => {
  const { state, announcement } = setup()

  state.value = 'error'
  await nextTick()
  vi.advanceTimersByTime(500)
  state.value = 'synced'
  await nextTick()
  vi.advanceTimersByTime(2000)

  expect(announcement.value).toBe('')
})

test('clears the announcement when the trouble is over', async () => {
  const { state, announcement } = setup('error')
  vi.advanceTimersByTime(1000)
  expect(announcement.value).toBe('Label')

  state.value = 'synced'
  await nextTick()

  expect(announcement.value).toBe('')
})

test('announces a trouble whatever the state, and again when it comes back after a retry', async () => {
  const { trouble, announcement } = setup('synced')
  trouble.value = '1 image could not be sent'
  await nextTick()
  vi.advanceTimersByTime(1000)
  expect(announcement.value).toBe('1 image could not be sent')

  trouble.value = ''
  await nextTick()
  expect(announcement.value).toBe('')
  trouble.value = '1 image could not be sent'
  await nextTick()
  vi.advanceTimersByTime(1000)

  expect(announcement.value).toBe('1 image could not be sent')
})

test('announces the state and the trouble together', async () => {
  const { trouble, announcement } = setup('error')
  trouble.value = '1 image could not be sent'
  await nextTick()
  vi.advanceTimersByTime(1000)

  expect(announcement.value).toBe('Label, 1 image could not be sent')
})
