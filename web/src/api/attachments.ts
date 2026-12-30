import type { Attachment } from '@calepin/shared'
import { csrfHeaders, httpFetch } from '@/api/transport'
import { ApiError, toApiError } from '@/api/errors'
import { expectedUserHeaders, unwrapData } from '@/api/sync'
import { askedWaitMs } from '@/helpers/retry_after'

/** Request headers of `PUT /api/attachments/:id` (the body is the raw file). */
export const attachmentHeaders = {
  noteId: 'X-Attachment-Note-Id',
  filename: 'X-Attachment-Filename',
  sha256: 'X-Attachment-Sha256',
} as const

export interface AttachmentUpload {
  noteId: string
  filename: string
  sha256: string
}

/** The attachment endpoints, as the upload queue and the viewer call them (fakes in tests). */
export interface AttachmentTransport {
  upload(id: string, blob: Blob, meta: AttachmentUpload): Promise<Attachment | null>
  download(id: string): Promise<Blob>
  remove(id: string): Promise<void>
}

async function send(path: string, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await httpFetch(path, init)
  } catch {
    throw new ApiError(0, 'E_NETWORK')
  }
  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null)
    throw toApiError(response.status, payload, askedWaitMs(response))
  }
  return response
}

/**
 * Files travel outside the sync mutation queue: `PUT` sends the whole file
 * (idempotent, so repeating it after a cut is the resume), `GET` returns the
 * bytes, `DELETE` removes the file.
 */
export const attachmentsApi = {
  async upload(
    id: string,
    blob: Blob,
    meta: AttachmentUpload,
    expectedUser: string
  ): Promise<Attachment | null> {
    const response = await send(`/api/attachments/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        ...expectedUserHeaders(expectedUser),
        ...csrfHeaders(),
        Accept: 'application/json',
        'Content-Type': blob.type,
        [attachmentHeaders.noteId]: meta.noteId,
        [attachmentHeaders.filename]: encodeURIComponent(meta.filename),
        [attachmentHeaders.sha256]: meta.sha256,
      },
      body: blob,
    })
    const body = (await response.json().catch(() => null)) as Attachment | { data: Attachment } | null
    return body ? unwrapData(body) : null
  },
  async download(id: string, expectedUser: string): Promise<Blob> {
    const response = await send(`/api/attachments/${encodeURIComponent(id)}`, {
      method: 'GET',
      headers: expectedUserHeaders(expectedUser),
    })
    return response.blob()
  },
  async remove(id: string, expectedUser: string): Promise<void> {
    await send(`/api/attachments/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { ...expectedUserHeaders(expectedUser), ...csrfHeaders(), Accept: 'application/json' },
    })
  },
}

/** The attachment endpoints on behalf of `userId`. */
export function attachmentTransportFor(userId: string): AttachmentTransport {
  return {
    upload: (id, blob, meta) => attachmentsApi.upload(id, blob, meta, userId),
    download: (id) => attachmentsApi.download(id, userId),
    remove: (id) => attachmentsApi.remove(id, userId),
  }
}
