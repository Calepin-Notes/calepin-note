/**
 * Public share contract (SPEC §5 `shared_notes`, §8.8): a note published
 * through an unguessable link, read-only, without any account data. Links
 * are created and revoked online (`POST` / `DELETE /api/notes/:id/share`);
 * their state reaches the devices through the pull.
 */
import type { IsoDateTime, SyncedEntityBase, Uuid } from './entities.js'

/**
 * A public link of a note. Written by the server only. A revoked link keeps
 * its row (`revoked_at` set); sharing the note again creates a new row with
 * a new slug. A note has at most one link that is not revoked.
 */
export interface SharedNote extends SyncedEntityBase {
  note_id: Uuid
  public_slug: string
  revoked_at: IsoDateTime | null
}

/** Answer of `POST /api/notes/:id/share` (201 when created, 200 when the note was already shared). */
export interface SharedNoteResponse {
  share: SharedNote
}

/**
 * What the public page receives (`GET /api/shared/:slug`): the note text
 * only. No id, owner, notebook, tag or status ever leaves the account.
 */
export interface PublicSharedNote {
  title: string
  body: string
  updated_at: IsoDateTime
}

export interface PublicSharedNoteResponse {
  note: PublicSharedNote
}

/**
 * Query flag of `GET /api/sync/pull` (`1` or `true`) asking for the share
 * rows too, like `pullIncludeAttachmentsParam`: a client that pulled without
 * it must pull again from `since=0` to get the older rows.
 */
export const pullIncludeSharesParam = 'include_shares'

/** Bytes of randomness in a slug (128 bits), written in base64url. */
export const publicSlugBytes = 16
/** Shape of a slug: 22 base64url characters. */
export const publicSlugPattern = /^[A-Za-z0-9_-]{22}$/

export function isPublicSlug(value: unknown): value is string {
  return typeof value === 'string' && publicSlugPattern.test(value)
}

/** Path prefix of the public page in the SPA: `/s/<slug>`. */
export const sharedNotePathPrefix = '/s/'

export function sharedNotePath(slug: string): string {
  return `${sharedNotePathPrefix}${slug}`
}

/** Full public link, from the origin the app is served on. */
export function sharedNoteUrl(origin: string, slug: string): string {
  return `${origin.replace(/\/+$/, '')}${sharedNotePath(slug)}`
}

/** API path of the public note. */
export function publicSharedNoteApiPath(slug: string): string {
  return `/api/shared/${slug}`
}

/** API path of an image of the public note (only attachments of that note are served). */
export function publicSharedAttachmentApiPath(slug: string, attachmentId: Uuid): string {
  return `/api/shared/${slug}/attachments/${attachmentId}`
}

/** Error codes of the share API (`{ message, code }` bodies). */
export const shareErrorCodes = {
  /** HTTP 404: unknown or revoked link, trashed or deleted note, deleted account. */
  notFound: 'E_SHARED_NOTE_NOT_FOUND',
} as const
export type ShareErrorCode = (typeof shareErrorCodes)[keyof typeof shareErrorCodes]
