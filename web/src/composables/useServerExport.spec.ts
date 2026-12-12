import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import { useServerExport } from './useServerExport'

const downloads = vi.hoisted(() => [] as string[])
vi.mock('@/helpers/download', () => ({
  downloadBlob: (_blob: Blob, fileName: string) => downloads.push(fileName),
}))

const account = vi.hoisted(() => vi.fn())
vi.mock('@/api/export', () => ({ exportApi: { account } }))

beforeEach(() => {
  downloads.length = 0
  account.mockReset()
})
afterEach(() => vi.restoreAllMocks())

test('saves the archive under the name the server gave', async () => {
  account.mockResolvedValue({ blob: new Blob(['zip']), fileName: 'a.zip' })
  const exporter = useServerExport()

  await exporter.download()

  expect(downloads).toEqual(['a.zip'])
  expect(exporter.fileName.value).toBe('a.zip')
  expect(exporter.errorKey.value).toBeNull()
  expect(exporter.busy.value).toBe(false)
})

test('records the message key of a failure and saves nothing', async () => {
  account.mockRejectedValue(new ApiError(429, 'E_TOO_MANY_REQUESTS'))
  const exporter = useServerExport()

  await exporter.download()

  expect(downloads).toEqual([])
  expect(exporter.errorKey.value).toBe('export.server.tooMany')
  expect(exporter.fileName.value).toBeNull()
  expect(exporter.busy.value).toBe(false)
})

test('clears the previous failure when trying again', async () => {
  account.mockRejectedValueOnce(new ApiError(0, 'E_NETWORK'))
  account.mockResolvedValueOnce({ blob: new Blob(['zip']), fileName: 'a.zip' })
  const exporter = useServerExport()
  await exporter.download()

  await exporter.download()

  expect(exporter.errorKey.value).toBeNull()
  expect(exporter.fileName.value).toBe('a.zip')
})
