import { expect, test, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { zipFiles } from './zip'

function unzipText(data: Uint8Array): Record<string, string> {
  return Object.fromEntries(Object.entries(unzipSync(data)).map(([path, bytes]) => [path, strFromU8(bytes)]))
}

test('stores files at their paths, in UTF-8', async () => {
  const data = await zipFiles([
    { path: 'Work/Plan.md', content: '# Été 🎉' },
    { path: 'top.md', content: 'x' },
  ])
  expect(unzipText(data)).toEqual({ 'Work/Plan.md': '# Été 🎉', 'top.md': 'x' })
})

test('adds a directory entry per folder, empty ones included', async () => {
  const data = await zipFiles([{ path: 'Work/Plan.md', content: 'x' }], ['Work', 'Work/Empty'])
  expect(Object.keys(unzipSync(data)).toSorted()).toEqual(['Work/', 'Work/Empty/', 'Work/Plan.md'])
})

test('stores the bytes of an image as they are', async () => {
  const image = new Uint8Array([0x89, 0x50, 0x00, 0xff, 0x0d, 0x0a])

  const data = await zipFiles([{ path: 'attachments/a1/cat.png', content: image }])

  expect(unzipSync(data)['attachments/a1/cat.png']).toEqual(image)
})

test('keeps line endings byte for byte', async () => {
  const data = await zipFiles([{ path: 'a.md', content: 'one\r\ntwo\n' }])
  expect(unzipText(data)['a.md']).toBe('one\r\ntwo\n')
})

test('produces an empty but valid archive when there is nothing to export', async () => {
  expect(unzipSync(await zipFiles([]))).toEqual({})
})

test('archives a file dated 1970 or after 2099 instead of failing', async () => {
  const data = await zipFiles([
    { path: 'old.md', content: 'reset clock', mtime: '1970-01-01T00:00:00.000Z' },
    { path: 'future.md', content: 'far ahead', mtime: '2150-01-01T00:00:00.000Z' },
    { path: 'broken.md', content: 'bad date', mtime: 'not a date' },
  ])

  expect(unzipText(data)).toEqual({
    'old.md': 'reset clock',
    'future.md': 'far ahead',
    'broken.md': 'bad date',
  })
})

test('archives folders even when the device clock is out of the ZIP range', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(0))
  try {
    const data = await zipFiles([{ path: 'Work/a.md', content: 'x' }], ['Work'])

    expect(Object.keys(unzipSync(data)).toSorted()).toEqual(['Work/', 'Work/a.md'])
  } finally {
    vi.useRealTimers()
  }
})
