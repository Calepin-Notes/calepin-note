import { test } from '@japa/runner'
import { publicSlugBytes, publicSlugPattern } from '@calepin/shared'
import { generatePublicSlug } from '#helpers/public_slug'

test.group('helpers / public_slug', () => {
  test('writes 16 random bytes in base64url, matching the shared pattern', ({ assert }) => {
    const slug = generatePublicSlug()

    assert.match(slug, publicSlugPattern)
    assert.lengthOf(Buffer.from(slug, 'base64url'), publicSlugBytes)
  })

  test('never gives the same slug twice', ({ assert }) => {
    const slugs = Array.from({ length: 500 }, () => generatePublicSlug())

    assert.equal(new Set(slugs).size, slugs.length)
  })
})
