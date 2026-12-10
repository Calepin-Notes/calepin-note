import { createHash } from 'node:crypto'
import { v7 as uuidv7 } from 'uuid'
import type { ApiClient } from '@japa/api-client'
import { expectedUserHeader, type AttachmentMimeType } from '@calepin/shared'
import type User from '#models/user'

/** First bytes of each accepted type, followed by filler up to `size`. */
const signatures: Record<AttachmentMimeType, Buffer> = {
  'image/png': Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  'image/jpeg': Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  'image/gif': Buffer.from('GIF89a'),
  'image/webp': Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]),
}

/** A file that starts like a real image of `mime`, `size` bytes long. */
export function imageBytes(mime: AttachmentMimeType = 'image/png', size = 256, fill = 7): Buffer {
  const head = signatures[mime]
  return Buffer.concat([head, Buffer.alloc(Math.max(size - head.length, 0), fill)])
}

export function sha256Of(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export interface UploadOptions {
  id?: string
  noteId: string
  bytes?: Buffer
  mime?: string
  filename?: string
  sha256?: string
}

/** `PUT /api/attachments/:id` as a signed-in client holding `user`'s data. */
export function uploadAs(client: ApiClient, user: User, options: UploadOptions) {
  const bytes = options.bytes ?? imageBytes()
  const request = client
    .put(`/api/attachments/${options.id ?? uuidv7()}`)
    .loginAs(user)
    .header(expectedUserHeader, user.id)
    .header('Content-Type', options.mime ?? 'image/png')
    .header('X-Attachment-Note-Id', options.noteId)
    .header('X-Attachment-Filename', encodeURIComponent(options.filename ?? 'schéma 1.png'))
    .header('X-Attachment-Sha256', options.sha256 ?? sha256Of(bytes))
  // Raw body: the API client only knows JSON and forms, superagent sends buffers.
  request.request.send(bytes)
  return request
}

export function downloadAs(client: ApiClient, user: User, id: string) {
  return client.get(`/api/attachments/${id}`).loginAs(user).header(expectedUserHeader, user.id)
}

export function deleteAttachmentAs(client: ApiClient, user: User, id: string) {
  return client.delete(`/api/attachments/${id}`).loginAs(user).header(expectedUserHeader, user.id)
}
