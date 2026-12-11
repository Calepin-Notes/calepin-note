import { inject } from '@adonisjs/core'
import Note from '#models/note'
import OwnedRepository from '#services/owned_repository'
import AttachmentService from '#services/attachment_service'
import SharedSlugResolver from '#services/shared_slug_resolver'
import { isUuid } from '#helpers/uuid'
import { AttachmentNotFoundError } from '#exceptions/attachment_errors'
import { SharedNoteNotFoundError } from '#exceptions/share_errors'
import type { AttachmentFile } from '#types/attachments'
import type { ResolvedShare } from '#types/shares'

/**
 * What a visitor holding a public link may read (SPEC §8.8): the current
 * text of the shared note and its images, nothing else of the account. The
 * slug is resolved to its owner by `SharedSlugResolver`; every read after
 * that goes through the owner scope. Anything that is not a live link of a
 * live note answers `SharedNoteNotFoundError`, whatever the reason.
 */
@inject()
export default class PublicShareService {
  constructor(
    private resolver: SharedSlugResolver,
    private attachments: AttachmentService
  ) {}

  /**
   * The note behind a public link, in its current state.
   *
   * @throws SharedNoteNotFoundError for a malformed, unknown or revoked
   * slug, a trashed or deleted note, a deleted account
   */
  async note(slug: unknown): Promise<Note> {
    const { note } = await this.resolveLiveNote(slug)
    return note
  }

  /**
   * An image of the note behind a public link: a live attachment whose
   * `note_id` is that note, with its bytes.
   *
   * @throws SharedNoteNotFoundError as `note`, and for an attachment that
   * is missing, deleted, malformed or attached to another note
   */
  async attachment(slug: unknown, attachmentId: unknown): Promise<AttachmentFile> {
    if (!isUuid(attachmentId)) throw new SharedNoteNotFoundError()
    const { share } = await this.resolveLiveNote(slug)
    try {
      return await this.attachments.readOfOwner(share.ownerId, attachmentId, share.noteId)
    } catch (error) {
      if (error instanceof AttachmentNotFoundError) throw new SharedNoteNotFoundError()
      throw error
    }
  }

  private async resolveLiveNote(slug: unknown): Promise<{ share: ResolvedShare; note: Note }> {
    const share = await this.resolver.resolve(slug)
    if (!share) throw new SharedNoteNotFoundError()
    const note = await new OwnedRepository(Note, share.ownerId).find(share.noteId)
    if (!note || note.deletedAt || note.trashedAt) throw new SharedNoteNotFoundError()
    return { share, note }
  }
}
