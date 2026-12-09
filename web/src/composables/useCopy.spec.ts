import { afterEach, expect, test, vi } from 'vitest'
import { copyNoticeMs, useCopy } from './useCopy'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('copies an id and announces it for a moment', async () => {
  vi.useFakeTimers()
  const writeText = vi.fn(() => Promise.resolve())
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const { copyId, notice } = useCopy()

  await copyId('0190-id')

  expect(writeText).toHaveBeenCalledWith('0190-id')
  expect(notice.value).toBe('id')
  vi.advanceTimersByTime(copyNoticeMs)
  expect(notice.value).toBeNull()
})

test('announces a failure when the clipboard refuses', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('denied')) } })
  const { copyId, notice } = useCopy()

  await copyId('x')

  expect(notice.value).toBe('failed')
})

test('announces a failure without a clipboard', async () => {
  vi.stubGlobal('navigator', {})
  const { copyId, notice } = useCopy()

  await copyId('x')

  expect(notice.value).toBe('failed')
})

test('names what was copied', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.resolve() } })
  const { copy, notice } = useCopy()

  await copy('claude mcp add …', 'command')

  expect(notice.value).toBe('command')
})
