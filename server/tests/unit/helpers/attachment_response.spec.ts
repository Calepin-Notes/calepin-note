import { test } from '@japa/runner'
import { attachmentDownloadHeaders } from '#helpers/attachment_response'

test.group('helpers / attachment_response', () => {
  test('gives the stored type, the hash as ETag and headers that keep the file inert', ({
    assert,
  }) => {
    const headers = attachmentDownloadHeaders({ mimeType: 'image/webp', sha256: 'AB'.repeat(32) })

    assert.deepEqual(headers, {
      'Content-Type': 'image/webp',
      'X-Content-Type-Options': 'nosniff',
      'ETag': `"${'ab'.repeat(32)}"`,
      'Content-Disposition': 'inline',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    })
  })

  test('leaves the cache policy to the caller', ({ assert }) => {
    const headers = attachmentDownloadHeaders({ mimeType: 'image/png', sha256: 'a'.repeat(64) })

    assert.notProperty(headers, 'Cache-Control')
    assert.notProperty(headers, 'Vary')
  })
})
