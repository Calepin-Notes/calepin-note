import { afterEach, expect, test, vi } from 'vitest'
import { downloadBlob, revokeDelayMs } from './download'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function mockObjectUrls() {
  const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:fake-url')
  const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  return { create, revoke }
}

test('clicks a temporary download link carrying the file name', () => {
  mockObjectUrls()
  const clicked: { href: string; download: string }[] = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({ href: this.href, download: this.download })
  })

  downloadBlob(new Blob(['hi']), 'note.md')

  expect(clicked).toEqual([{ href: 'blob:fake-url', download: 'note.md' }])
  expect(document.querySelector('a[download]')).toBeNull()
})

test('revokes the object URL after the delay', () => {
  vi.useFakeTimers()
  const { revoke } = mockObjectUrls()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)

  downloadBlob(new Blob(['hi']), 'note.md')
  expect(revoke).not.toHaveBeenCalled()
  vi.advanceTimersByTime(revokeDelayMs)

  expect(revoke).toHaveBeenCalledWith('blob:fake-url')
})

test('removes the link and still revokes when the click throws', () => {
  vi.useFakeTimers()
  const { revoke } = mockObjectUrls()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {
    throw new Error('blocked')
  })

  expect(() => downloadBlob(new Blob(['hi']), 'note.md')).toThrow('blocked')
  vi.advanceTimersByTime(revokeDelayMs)

  expect(document.querySelector('a[download]')).toBeNull()
  expect(revoke).toHaveBeenCalledOnce()
})
