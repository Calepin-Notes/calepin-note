import { attachmentMimeTypes, detectImageMimeType, type AttachmentLimits } from '@calepin/shared'
import type { LocalAttachment } from '@/db/database'
import type { AttachedImage } from '@/stores/attachments'
import type { AddAttachmentInput } from './local_api_input'
import { LocalApiError } from './local_api_routes'

/**
 * Attachments over the desktop app's local HTTP server (SPEC §8.10, issue
 * #198). A file travels as base64 inside the JSON body, both ways, like
 * the MCP attachment tools: the files are small (`AttachmentLimits`), and
 * one body format keeps the native relay a plain UTF-8 pipe.
 */

/** Bytes of standard base64 text (already checked by `addAttachmentInput`). */
export function base64Bytes(data: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
}

/** Base64 text of some bytes, built in slices (no argument list over the engine's limit). */
export function bytesBase64(bytes: Uint8Array): string {
  const slice = 0x8000
  const chunks = Array.from({ length: Math.ceil(bytes.length / slice) }, (_, index) =>
    String.fromCharCode(...bytes.subarray(index * slice, (index + 1) * slice))
  )
  return btoa(chunks.join(''))
}

/**
 * The file a script sent, typed from its bytes (the type it may claim is
 * never trusted): an image of an accepted type, else 415.
 */
export function attachmentFile(input: AddAttachmentInput): File {
  const bytes = base64Bytes(input.data)
  const type = detectImageMimeType(bytes)
  if (!type) throw unsupportedType()
  return new File([bytes], input.filename, { type })
}

const unsupportedType = () =>
  new LocalApiError(415, 'unsupported_attachment_type', { accepted: [...attachmentMimeTypes] })

type Refusal = Exclude<AttachedImage, { id: string }>['reason']

const refusals: Record<Refusal, (limits: AttachmentLimits) => LocalApiError> = {
  not_image: unsupportedType,
  unsupported: unsupportedType,
  unreadable: () => new LocalApiError(422, 'invalid_input', { field: 'data', reason: 'unreadable_image' }),
  // Every 413 names the limit, as the one `addAttachmentInput` answers before decoding.
  too_large: ({ maxFileBytes }) =>
    new LocalApiError(413, 'attachment_too_large', { max_bytes: maxFileBytes }),
  animated_too_large: ({ maxFileBytes }) =>
    new LocalApiError(413, 'attachment_too_large', { max_bytes: maxFileBytes, reason: 'animated_gif' }),
  quota: ({ storageQuotaBytes }) =>
    new LocalApiError(413, 'attachment_quota_exceeded', { max_bytes: storageQuotaBytes }),
  storage: () => new LocalApiError(503, 'app_unavailable'),
}

/** The answer for an image the attachments store refused. */
export function attachmentRefusal(reason: Refusal, limits: AttachmentLimits): LocalApiError {
  return refusals[reason](limits)
}

/**
 * The attachments a script sees, oldest first (as `list_attachments`):
 * not deleted, and not refused for good by the server (it will never hold
 * them; the app shows them as failed).
 */
export function visibleAttachments<T extends LocalAttachment>(rows: readonly T[]): T[] {
  return rows
    .filter((row) => row.deleted_at === null && row.upload_state !== 'failed')
    .toSorted((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id))
}
