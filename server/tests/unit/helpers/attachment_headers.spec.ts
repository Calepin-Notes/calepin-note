import { test } from '@japa/runner'
import { attachmentHeaders, decodeHeader, readAttachmentHeaders } from '#helpers/attachment_headers'

test.group('attachment headers', () => {
  test('decodes a URL-encoded file name', ({ assert }) => {
    assert.equal(decodeHeader(encodeURIComponent('schéma 1.png')), 'schéma 1.png')
  })

  test('keeps a malformed escape as is instead of throwing', ({ assert }) => {
    assert.equal(decodeHeader('%E0%A4%A'), '%E0%A4%A')
    assert.isUndefined(decodeHeader(undefined))
  })

  test('reads the three headers', ({ assert }) => {
    const headers: Record<string, string> = {
      [attachmentHeaders.noteId]: ' id ',
      [attachmentHeaders.filename]: 'a%20b.png',
      [attachmentHeaders.sha256]: 'ff',
    }

    assert.deepEqual(
      readAttachmentHeaders((name) => headers[name]),
      {
        note_id: 'id',
        filename: 'a b.png',
        sha256: 'ff',
      }
    )
  })
})
