import { vi } from 'vitest'
import type { Attachment } from '@calepin/shared'
import type { AttachmentTransport } from '@/api/attachments'
import { ApiError } from '@/api/errors'
import type { ImageCodec } from '@/helpers/image_processing'

/** A server for attachments, kept in memory; `failWith` makes the next calls fail. */
export interface FakeAttachmentServer extends AttachmentTransport {
  files: Map<string, Blob>
  uploads: { id: string; noteId: string; filename: string; sha256: string; type: string }[]
  upload: ReturnType<typeof vi.fn<AttachmentTransport['upload']>>
  download: ReturnType<typeof vi.fn<AttachmentTransport['download']>>
  remove: ReturnType<typeof vi.fn<AttachmentTransport['remove']>>
  /** Errors thrown by the next upload calls, in order. */
  uploadErrors: Error[]
  removeErrors: Error[]
}

export function fakeAttachmentServer(): FakeAttachmentServer {
  const server: FakeAttachmentServer = {
    files: new Map(),
    uploads: [],
    uploadErrors: [],
    removeErrors: [],
    upload: vi.fn(async (id, blob, meta) => {
      const error = server.uploadErrors.shift()
      if (error) throw error
      server.files.set(id, blob)
      server.uploads.push({
        id,
        noteId: meta.noteId,
        filename: meta.filename,
        sha256: meta.sha256,
        type: blob.type,
      })
      return { id, revision: 1, sync_seq: 3, updated_at: '2026-12-10T12:00:00.000Z' } as Attachment
    }),
    download: vi.fn(async (id) => {
      const blob = server.files.get(id)
      if (!blob) throw new ApiError(404, 'E_ATTACHMENT_NOT_FOUND')
      return blob
    }),
    remove: vi.fn(async (id) => {
      const error = server.removeErrors.shift()
      if (error) throw error
      server.files.delete(id)
    }),
  }
  return server
}

/** Decodes every file as 100x100 and encodes a 10-byte WebP: no canvas in tests. */
export const fakeCodec: ImageCodec = {
  decode: async () => ({ width: 100, height: 100 }),
  encode: async () => new Blob([new Uint8Array(10)], { type: 'image/webp' }),
}

export function imageFile(name = 'cat.png', type = 'image/png', bytes = 'png-bytes'): File {
  return new File([bytes], name, { type })
}
