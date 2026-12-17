import { expect, test } from 'vitest'
import { attachmentMimeTypes, maxAttachmentBytes, maxAttachmentsBytesPerUser } from '@calepin/shared'
import type { LocalAttachment } from '@/db/database'
import {
  attachmentFile,
  attachmentRefusal,
  base64Bytes,
  bytesBase64,
  visibleAttachments,
} from './local_api_attachments'
import { LocalApiError } from './local_api_routes'

const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]

function refusal(read: () => unknown): LocalApiError {
  try {
    read()
  } catch (error) {
    if (error instanceof LocalApiError) return error
  }
  throw new Error('expected a refusal')
}

test('decodes base64 into bytes and encodes them back', () => {
  const bytes = new Uint8Array(png)

  expect([...base64Bytes(bytesBase64(bytes))]).toEqual(png)
  expect(bytesBase64(new Uint8Array([65, 66, 67]))).toBe('QUJD')
})

test('encodes a file larger than one slice of characters', () => {
  const bytes = new Uint8Array(100_000).map((_, index) => index % 256)

  expect(base64Bytes(bytesBase64(bytes))).toEqual(bytes)
})

test('types the sent file from its bytes, whatever its name says', async () => {
  const file = attachmentFile({ filename: 'chart.jpg', data: bytesBase64(new Uint8Array(png)) })

  expect(file.name).toBe('chart.jpg')
  expect(file.type).toBe('image/png')
  expect([...new Uint8Array(await file.arrayBuffer())]).toEqual(png)
})

test('answers 415 for a file that is not an accepted image', () => {
  const svg = btoa('<svg xmlns="http://www.w3.org/2000/svg"/>')

  expect(refusal(() => attachmentFile({ filename: 'a.png', data: svg }))).toMatchObject({
    status: 415,
    code: 'unsupported_attachment_type',
    details: { accepted: [...attachmentMimeTypes] },
  })
})

test('turns each reason the attachments store gives into a status and a code', () => {
  const answers = (
    ['not_image', 'unsupported', 'unreadable', 'too_large', 'animated_too_large', 'quota', 'storage'] as const
  ).map((reason) => {
    const error = attachmentRefusal(reason)
    return [error.status, error.code]
  })

  expect(answers).toEqual([
    [415, 'unsupported_attachment_type'],
    [415, 'unsupported_attachment_type'],
    [422, 'invalid_input'],
    [413, 'attachment_too_large'],
    [413, 'attachment_too_large'],
    [413, 'attachment_quota_exceeded'],
    [503, 'app_unavailable'],
  ])
})

test('tells a script the limit it went past in every 413', () => {
  const details = (['too_large', 'animated_too_large', 'quota'] as const).map(
    (reason) => attachmentRefusal(reason).details
  )

  expect(details).toEqual([
    { max_bytes: maxAttachmentBytes },
    { max_bytes: maxAttachmentBytes, reason: 'animated_gif' },
    { max_bytes: maxAttachmentsBytesPerUser },
  ])
})

function row(id: string, fields: Partial<LocalAttachment> = {}): LocalAttachment {
  return {
    id,
    user_id: 'user-1',
    revision: 1,
    sync_seq: 1,
    created_at: '2026-12-10T10:00:00.000Z',
    updated_at: '2026-12-10T10:00:00.000Z',
    deleted_at: null,
    note_id: 'note-1',
    filename: `${id}.webp`,
    mime_type: 'image/webp',
    size_bytes: 10,
    sha256: 'ab'.repeat(32),
    upload_state: 'uploaded',
    ...fields,
  }
}

test('shows the attachments oldest first, without deleted ones nor those the server refused', () => {
  const rows = [
    row('c', { created_at: '2026-12-11T10:00:00.000Z', upload_state: 'pending' }),
    row('b'),
    row('a'),
    row('gone', { deleted_at: '2026-12-12T10:00:00.000Z' }),
    row('refused', { upload_state: 'failed' }),
  ]

  expect(visibleAttachments(rows).map((attachment) => attachment.id)).toEqual(['a', 'b', 'c'])
})

test('shows no attachment of a note that has none', () => {
  expect(visibleAttachments([])).toEqual([])
})
