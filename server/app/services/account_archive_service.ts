import { inject } from '@adonisjs/core'
import logger from '@adonisjs/core/services/logger'
import { ZipArchive, type EntryData } from 'archiver'
import {
  archiveAttachmentPath,
  accountArchiveEntries,
  accountArchiveName,
  zipTimestamp,
} from '@calepin/shared'
import type User from '#models/user'
import AccountExportService from '#services/account_export_service'
import AttachmentStorage from '#services/attachment_storage'
import PlanService from '#services/plan_service'
import AccountExportTransformer from '#transformers/account_export_transformer'
import { accountManifest, exportedSnapshot, planAccountArchive } from '#helpers/account_archive'
import type {
  AccountArchive,
  AccountArchivePlan,
  AccountExportSnapshot,
} from '#types/account_export'

/** Compression level of the entries (zlib 0–9): Markdown and JSON shrink well, images barely. */
const compressionLevel = 6

/**
 * Builds the full account export (SPEC §8.8, §9 `GET /api/export`) as a
 * streamed ZIP: the Markdown tree under `notes/`, the attachment files
 * under `attachments/`, then `account.json`. The database is read before
 * the first byte is sent; only attachment files are read while streaming,
 * one at a time, as the client takes the bytes.
 */
@inject()
export default class AccountArchiveService {
  constructor(
    private exports: AccountExportService,
    private storage: AttachmentStorage,
    private plans: PlanService
  ) {}

  /**
   * The archive of the user's account. The returned stream produces the
   * ZIP as it is read; destroying it (client gone) stops the work.
   */
  async open(user: User, now: Date = new Date()): Promise<AccountArchive> {
    const source = await this.exports.collect(user)
    const snapshot = exportedSnapshot(new AccountExportTransformer(source).toObject(this.plans))
    const plan = planAccountArchive(snapshot)
    const archive = new ZipArchive({ zlib: { level: compressionLevel } })
    archive.on('warning', (error) => {
      logger.warn({ err: error, userId: user.id }, 'account export warning')
    })
    // Always listened to: an error before the response pipes the stream must not crash the process.
    archive.on('error', (error) => {
      logger.error({ err: error, userId: user.id }, 'account export failed while streaming')
    })
    void this.fill({ archive, userId: user.id, snapshot, plan, now }).catch((error: unknown) => {
      // Destroyed already: the client went away, nothing more to do.
      if (archive.destroyed) return
      archive.destroy(error instanceof Error ? error : new Error(String(error)))
    })
    return { fileName: accountArchiveName(now), stream: archive }
  }

  /** Writes every entry in order, then closes the archive. */
  private async fill(context: {
    archive: ZipArchive
    userId: string
    snapshot: AccountExportSnapshot
    plan: AccountArchivePlan
    now: Date
  }): Promise<void> {
    const { archive, snapshot, plan, now } = context
    const folderDate = zipTimestamp(undefined, now)
    for (const folder of plan.folders) {
      await appendEntry(archive, null, { name: `${folder}/`, type: 'directory', date: folderDate })
    }
    for (const file of plan.files) {
      await appendEntry(archive, file.content, {
        name: file.path,
        date: zipTimestamp(file.mtime, now),
      })
    }
    const attachments = await this.appendAttachments(context)
    const manifest = accountManifest(snapshot, {
      exportedAt: now.toISOString(),
      notes: plan.notePaths,
      attachments,
    })
    await appendEntry(archive, `${JSON.stringify(manifest, null, 2)}\n`, {
      name: accountArchiveEntries.manifest,
      date: folderDate,
    })
    await archive.finalize()
  }

  /**
   * Adds each attachment file, read from disk one at a time. A file lost
   * on disk is skipped (and logged): the rest of the export still matters.
   * Returns the archive path of each file written, by attachment id.
   */
  private async appendAttachments(context: {
    archive: ZipArchive
    userId: string
    snapshot: AccountExportSnapshot
    now: Date
  }): Promise<Map<string, string>> {
    const { archive, userId, snapshot, now } = context
    const written = new Map<string, string>()
    for (const attachment of snapshot.attachments) {
      const bytes = await this.storage.read(userId, attachment.id)
      if (!bytes) {
        logger.warn({ userId, attachmentId: attachment.id }, 'attachment file missing on disk')
        continue
      }
      const path = archiveAttachmentPath(attachment)
      await appendEntry(archive, bytes, {
        name: path,
        date: zipTimestamp(attachment.updated_at, now),
      })
      written.set(attachment.id, path)
    }
    return written
  }
}

/**
 * Appends one entry and waits until the archive has written it, so that
 * memory holds one entry at a time and a slow client slows the reads down.
 * Rejects if the archive fails or is destroyed (client gone) meanwhile.
 * Kept here, not in a helper: it only drives the archive's events.
 */
function appendEntry(
  archive: ZipArchive,
  source: Buffer | string | null,
  data: EntryData
): Promise<void> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      archive.off('entry', onEntry)
      archive.off('error', onError)
      archive.off('close', onClose)
    }
    const onEntry = () => {
      cleanup()
      resolve()
    }
    const onError = (error: Error) => {
      cleanup()
      reject(error)
    }
    const onClose = () => onError(new Error('Account export closed before the end'))
    archive.on('entry', onEntry)
    archive.on('error', onError)
    archive.on('close', onClose)
    archive.append(source ?? Buffer.alloc(0), data)
  })
}
