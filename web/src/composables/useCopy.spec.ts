import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { noticeOf } from '@/test/notices'
import { copyNoticeMs, useCopy } from './useCopy'

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('copies an id and announces it for a moment', async () => {
  vi.useFakeTimers()
  const writeText = vi.fn(() => Promise.resolve())
  vi.stubGlobal('navigator', { clipboard: { writeText } })

  await useCopy().copyId('0190-id')

  expect(writeText).toHaveBeenCalledWith('0190-id')
  expect(noticeOf('copy')?.text).toBe('ID copied')
  vi.advanceTimersByTime(copyNoticeMs)
  expect(noticeOf('copy')).toBeUndefined()
})

test.each([
  ['the clipboard refuses', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } }],
  ['there is no clipboard', {}],
])('announces a failure when %s', async (_case, navigator) => {
  vi.stubGlobal('navigator', navigator)

  await useCopy().copyId('x')

  expect(noticeOf('copy')?.text).toBe('Could not copy')
})

test('names what was copied', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } })

  await useCopy().copy('claude mcp add …', 'command')

  expect(noticeOf('copy')?.text).toBe('Command copied')
})
