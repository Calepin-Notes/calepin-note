import { expect, test } from 'vitest'
import {
  attachmentUrl,
  isAttachmentMimeType,
  parseAttachmentUrl,
  parseImageSizing,
} from './attachments.js'

const id = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'

test('accepts raster image types only', () => {
  expect(isAttachmentMimeType('image/webp')).toBe(true)
  expect(isAttachmentMimeType('image/svg+xml')).toBe(false)
  expect(isAttachmentMimeType(undefined)).toBe(false)
})

test('round-trips an attachment URL', () => {
  expect(parseAttachmentUrl(attachmentUrl(id))).toBe(id)
})

test('rejects URLs that are not attachment references', () => {
  expect(parseAttachmentUrl('https://example.test/a.png')).toBeNull()
  expect(parseAttachmentUrl('attachment:not-a-uuid')).toBeNull()
})

test('parses width, height and the remaining alt text', () => {
  expect(parseImageSizing('w:320 h:240 A cat')).toEqual({
    size: { width: 320, height: 240 },
    alt: 'A cat',
  })
})

test('leaves a plain alt text untouched and ignores zero sizes', () => {
  expect(parseImageSizing('A cat')).toEqual({ size: {}, alt: 'A cat' })
  expect(parseImageSizing('w:0')).toEqual({ size: {}, alt: '' })
})
