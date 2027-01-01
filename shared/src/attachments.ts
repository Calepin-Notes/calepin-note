/**
 * Attachment contract (SPEC §5, §8, phase 9): images pasted or dropped in a
 * note. Metadata is pulled like a synced entity; the file travels outside
 * the mutation queue (`PUT` upload with resume, `GET` download).
 */
import type { SyncedEntityBase, Uuid } from './entities.js'

/** MIME types accepted for an attachment (no SVG: it can carry script). */
export const attachmentMimeTypes = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const
export type AttachmentMimeType = (typeof attachmentMimeTypes)[number]

export function isAttachmentMimeType(value: unknown): value is AttachmentMimeType {
  return typeof value === 'string' && (attachmentMimeTypes as readonly string[]).includes(value)
}

/** Largest stored file on the free plan, in bytes (1 MB). Clients resize below the limit of their plan. */
export const maxAttachmentBytes = 1024 * 1024
/**
 * Total stored attachment bytes per account on the free plan (50 MB). The
 * server reads the quota of an account from `PlanService`.
 */
export const maxAttachmentsBytesPerUser = 50 * 1024 * 1024
/** Largest stored file on the Pro plan, in bytes (10 MB): no plan goes over it. */
export const maxProAttachmentBytes = 10 * 1024 * 1024

/** What the plan of an account allows for its images (`AuthUser.attachmentLimits`). */
export interface AttachmentLimits {
  /** Largest file, in bytes. */
  maxFileBytes: number
  /** Total stored bytes. */
  storageQuotaBytes: number
}

/** Limits of the free plan: those of an account until its server says otherwise. */
export const freeAttachmentLimits: AttachmentLimits = {
  maxFileBytes: maxAttachmentBytes,
  storageQuotaBytes: maxAttachmentsBytesPerUser,
}
/** Longest side of an image after the client-side resize, in pixels. */
export const maxAttachmentDimension = 1600
/** Longest accepted file name, in characters. */
export const maxAttachmentFilenameLength = 255

/** Attachment metadata as sent by the server (never carries the bytes). */
export interface Attachment extends SyncedEntityBase {
  note_id: Uuid
  filename: string
  mime_type: AttachmentMimeType
  size_bytes: number
  /** Hexadecimal SHA-256 of the file. */
  sha256: string
}

/** Error codes of the attachment API (`{ message, code }` bodies). */
export const attachmentErrorCodes = {
  /** HTTP 413: file over the size its plan allows (`AttachmentLimits`). */
  tooLarge: 'E_ATTACHMENT_TOO_LARGE',
  /** HTTP 413: account over the storage of its plan (`AttachmentLimits`). */
  quotaExceeded: 'E_ATTACHMENT_QUOTA_EXCEEDED',
  /** HTTP 415: type not in `attachmentMimeTypes`, or bytes do not match it. */
  unsupportedType: 'E_ATTACHMENT_UNSUPPORTED_TYPE',
  /** HTTP 422: received bytes do not match the announced `sha256` or size. */
  checksumMismatch: 'E_ATTACHMENT_CHECKSUM_MISMATCH',
  /** HTTP 404: missing, deleted or foreign attachment (or its note). */
  notFound: 'E_ATTACHMENT_NOT_FOUND',
  /** HTTP 409: the id already holds a file with another `sha256`, or a deleted one. */
  conflict: 'E_ATTACHMENT_CONFLICT',
} as const
export type AttachmentErrorCode = (typeof attachmentErrorCodes)[keyof typeof attachmentErrorCodes]

/** Markdown reference to an attachment inside a note: `![alt](attachment:<id>)`. */
export const attachmentUrlScheme = 'attachment:'

export function attachmentUrl(id: Uuid): string {
  return `${attachmentUrlScheme}${id}`
}

/** Id of an `attachment:<uuid>` URL, or null. */
export function parseAttachmentUrl(url: string): Uuid | null {
  if (!url.startsWith(attachmentUrlScheme)) return null
  const id = url.slice(attachmentUrlScheme.length)
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) ? id : null
}

/** Sizing hint of `![w:320 h:240](…)` and its presets. */
export const attachmentSizePresets = { small: 160, medium: 320, large: 640 } as const
export interface AttachmentSize {
  width?: number
  height?: number
}

/** Parses the alt text of an image (`w:320 h:240 caption`), returning the size and remaining alt. */
export function parseImageSizing(alt: string): { size: AttachmentSize; alt: string } {
  const size: AttachmentSize = {}
  const rest: string[] = []
  for (const token of alt.split(/\s+/).filter(Boolean)) {
    const match = /^([wh]):(\d{1,4})$/.exec(token)
    if (match) {
      const value = Number(match[2])
      if (value > 0) size[match[1] === 'w' ? 'width' : 'height'] = value
      continue
    }
    rest.push(token)
  }
  return { size, alt: rest.join(' ') }
}
