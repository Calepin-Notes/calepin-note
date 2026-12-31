import { afterEach, expect, test, vi } from 'vitest'
import { collectAttachments, downloadTimeoutFor, downloadTimeoutMs, type AttachmentSource } from './attachment_files'

afterEach(() => vi.useRealTimers())

const blob = (text: string, type = 'image/webp') => new Blob([text], { type })

function source(overrides: Partial<AttachmentSource> = {}): AttachmentSource {
  return {
    stored: async () => null,
    download: async () => null,
    filename: async (id) => `${id}.webp`,
    sizeBytes: async () => null,
    ...overrides,
  }
}

test('takes the files of the device without asking the server', async () => {
  const download = vi.fn(async () => null)

  const files = await collectAttachments(['a'], source({ stored: async () => blob('A'), download }))

  expect(files.get('a')).toEqual({ filename: 'a.webp', bytes: new TextEncoder().encode('A') })
  expect(download).not.toHaveBeenCalled()
})

test('downloads the others, a few at a time', async () => {
  let running = 0
  let most = 0
  const download = async (id: string) => {
    running += 1
    most = Math.max(most, running)
    await Promise.resolve()
    running -= 1
    return blob(id)
  }
  const ids = Array.from({ length: 20 }, (_unused, index) => `i${index}`)

  const files = await collectAttachments(ids, source({ download }))

  expect([...files.keys()]).toEqual(ids)
  expect(most).toBeLessThanOrEqual(6)
})

test('leaves out an image that cannot be reached, and keeps the others', async () => {
  const download = async (id: string) => {
    if (id === 'broken') throw new Error('network')
    return id === 'gone' ? null : blob(id)
  }

  const files = await collectAttachments(['broken', 'gone', 'fine'], source({ download }))

  expect([...files.keys()]).toEqual(['fine'])
})

test('stops asking a server that no longer answers', async () => {
  vi.useFakeTimers()
  const download = vi.fn(() => new Promise<Blob | null>(() => undefined))
  const ids = Array.from({ length: 50 }, (_unused, index) => `i${index}`)
  const stored = async (id: string) => (id === 'i0' ? blob('kept') : null)

  const collected = collectAttachments(ids, source({ stored, download }))
  await vi.advanceTimersByTimeAsync(downloadTimeoutMs)

  expect([...(await collected).keys()]).toEqual(['i0'])
  expect(download.mock.calls.length).toBeLessThan(ids.length / 2)
})

test('gives a large image the time a slow connection needs', async () => {
  vi.useFakeTimers()
  const tenMegabytes = 10 * 1024 * 1024
  const download = (id: string) =>
    new Promise<Blob | null>((resolve) => setTimeout(() => resolve(blob(id)), 4 * downloadTimeoutMs))

  const collected = collectAttachments(['big'], source({ download, sizeBytes: async () => tenMegabytes }))
  await vi.advanceTimersByTimeAsync(4 * downloadTimeoutMs)

  expect([...(await collected).keys()]).toEqual(['big'])
  expect(downloadTimeoutFor(tenMegabytes)).toBe(downloadTimeoutMs + 320_000)
  expect(downloadTimeoutFor(null)).toBe(downloadTimeoutMs)
})

test('names a file this device has no name for after its type', async () => {
  const files = await collectAttachments(
    ['a'],
    source({ stored: async () => blob('A', 'image/png'), filename: async () => null })
  )

  expect(files.get('a')?.filename).toBe('image.png')
})
