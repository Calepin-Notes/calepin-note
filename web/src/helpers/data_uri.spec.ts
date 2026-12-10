import { expect, test, vi } from 'vitest'
import { blobToDataUri } from './data_uri'

test('encodes a file as a base64 data URI with its type', async () => {
  expect(await blobToDataUri(new Blob(['abc'], { type: 'image/png' }))).toBe('data:image/png;base64,YWJj')
})

test('encodes a file larger than one chunk', async () => {
  const bytes = new Uint8Array(100_000).fill(65)

  const uri = await blobToDataUri(new Blob([bytes], { type: 'image/gif' }))

  expect(atob(uri.split(',')[1] ?? '')).toBe('A'.repeat(100_000))
})

test('rejects when the file cannot be read', async () => {
  const failing = new Blob(['x'])
  vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
    queueMicrotask(() => this.dispatchEvent(new Event('error')))
  })

  await expect(blobToDataUri(failing)).rejects.toThrow()
  vi.restoreAllMocks()
})
