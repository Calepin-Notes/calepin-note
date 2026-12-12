import { expect, test } from 'vitest'
import {
  isPublicSlug,
  publicSharedAttachmentApiPath,
  publicSharedNoteApiPath,
  sharedNotePath,
  sharedNoteUrl,
} from './shares.js'

const slug = 'AbCdEfGhIjKlMnOpQrSt_-'

test('accepts a 22-character base64url slug', () => {
  expect(isPublicSlug(slug)).toBe(true)
})

test('refuses slugs of another length, alphabet or type', () => {
  expect(isPublicSlug(slug.slice(1))).toBe(false)
  expect(isPublicSlug(`${slug}a`)).toBe(false)
  expect(isPublicSlug('AbCdEfGhIjKlMnOpQrSt/+')).toBe(false)
  expect(isPublicSlug(undefined)).toBe(false)
})

test('builds the public page path and link', () => {
  expect(sharedNotePath(slug)).toBe(`/s/${slug}`)
  expect(sharedNoteUrl('https://example.test', slug)).toBe(`https://example.test/s/${slug}`)
})

test('ignores trailing slashes of the origin', () => {
  expect(sharedNoteUrl('https://example.test//', slug)).toBe(`https://example.test/s/${slug}`)
})

test('builds the public API paths', () => {
  expect(publicSharedNoteApiPath(slug)).toBe(`/api/shared/${slug}`)
  expect(publicSharedAttachmentApiPath(slug, 'abc')).toBe(`/api/shared/${slug}/attachments/abc`)
})
