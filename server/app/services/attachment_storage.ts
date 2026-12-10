import { randomUUID } from 'node:crypto'
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import app from '@adonisjs/core/services/app'
import env from '#start/env'

/**
 * Attachment files on the local disk: `<ATTACHMENTS_DIR>/<user_id>/<id>`
 * (default `storage/attachments`, relative to the server root). Ids are
 * UUIDs validated upstream; the path never comes from the client. Knows
 * nothing about ownership: callers resolve the row through the owner scope
 * first.
 */
export default class AttachmentStorage {
  /** Read on every call so that tests can point it to a temporary directory. */
  get root(): string {
    const dir = env.get('ATTACHMENTS_DIR') ?? 'storage/attachments'
    return isAbsolute(dir) ? dir : app.makePath(dir)
  }

  /**
   * Writes a file atomically (temporary name, then rename): a reader or a
   * retry never sees a half-written file.
   */
  async write(userId: string, id: string, bytes: Buffer): Promise<void> {
    const directory = join(this.root, userId)
    await mkdir(directory, { recursive: true })
    const temporary = join(directory, `.${id}.${randomUUID()}.tmp`)
    await writeFile(temporary, bytes)
    await rename(temporary, join(directory, id))
  }

  /** The file's bytes, or null when it is not on disk. */
  async read(userId: string, id: string): Promise<Buffer | null> {
    try {
      return await readFile(join(this.root, userId, id))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  /** Whether the file is on disk (a re-upload repairs a missing one). */
  async exists(userId: string, id: string): Promise<boolean> {
    return access(join(this.root, userId, id)).then(
      () => true,
      () => false
    )
  }

  /** Removes a file; a missing one is fine. */
  async remove(userId: string, id: string): Promise<void> {
    await rm(join(this.root, userId, id), { force: true })
  }

  /** Removes every file of a user (account deletion). */
  async removeUser(userId: string): Promise<void> {
    await rm(join(this.root, userId), { recursive: true, force: true })
  }
}
