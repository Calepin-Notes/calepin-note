import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { noticeMs, useNoticesStore } from './notices'

beforeEach(() => {
  setActivePinia(createPinia())
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

const texts = () => useNoticesStore().notices.map((notice) => notice.text)

test('keeps notices in the order they came, each for its own delay', () => {
  const store = useNoticesStore()

  store.show({ key: 'trash', text: 'Moved', duration: noticeMs * 2 })
  store.show({ key: 'copy', text: 'Copied' })

  expect(texts()).toEqual(['Moved', 'Copied'])
  vi.advanceTimersByTime(noticeMs)
  expect(texts()).toEqual(['Moved'])
  vi.advanceTimersByTime(noticeMs)
  expect(texts()).toEqual([])
})

test('replaces the notice of the same key, and starts its delay again', () => {
  const store = useNoticesStore()
  store.show({ key: 'copy', text: 'ID copied' })
  const [first] = store.notices
  vi.advanceTimersByTime(noticeMs - 1)

  store.show({ key: 'copy', text: 'ID copied' })
  vi.advanceTimersByTime(noticeMs - 1)

  expect(texts()).toEqual(['ID copied'])
  expect(store.notices[0]?.id).not.toBe(first?.id)
})

test('keeps a notice without a delay until it is closed', () => {
  const store = useNoticesStore()
  store.show({ key: 'export', text: 'Failed', tone: 'error', duration: null })

  vi.advanceTimersByTime(noticeMs * 100)
  expect(texts()).toEqual(['Failed'])

  store.dismiss('export')
  expect(texts()).toEqual([])
})

test('a notice held stays, and goes a full delay after it is released', () => {
  const store = useNoticesStore()
  store.show({ key: 'trash', text: 'Moved' })

  store.hold('trash')
  vi.advanceTimersByTime(noticeMs * 2)
  expect(texts()).toEqual(['Moved'])

  store.release('trash')
  vi.advanceTimersByTime(noticeMs - 1)
  expect(texts()).toEqual(['Moved'])
  vi.advanceTimersByTime(1)
  expect(texts()).toEqual([])
})

test('releasing a notice already gone changes nothing', () => {
  const store = useNoticesStore()

  store.release('copy')
  vi.advanceTimersByTime(noticeMs)

  expect(texts()).toEqual([])
})

test('changes the text of a notice in place, and nothing once it is closed', () => {
  const store = useNoticesStore()
  store.show({ key: 'export', text: '1 of 9', duration: null })
  const id = store.notices[0]?.id

  store.update('export', '2 of 9')
  expect(store.notices).toMatchObject([{ id, text: '2 of 9' }])

  store.dismiss('export')
  store.update('export', '3 of 9')
  expect(texts()).toEqual([])
})
