import { randomUUID } from 'node:crypto'
import { access, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import app from '@adonisjs/core/services/app'
import env from '#start/env'
import { isUuid } from '#helpers/uuid'
import type { StoredFile } from '#types/attachment_purge'

/** Name of a file being written (see `write`), left behind when the process is cut. */
const temporaryFile = /^\.[0-9a-f-]{36}\.[0-9a-f-]{36}\.tmp$/

/** Null when the path does not exist (or no longer). */
async function orNullIfMissing<T>(work: Promise<T>): Promise<T | null> {
  try {
    return await work
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

/** Refuses anything that is not a UUID: the path is never built from free text. */
function assertUuid(...values: string[]): void {
  if (!values.every((value) => isUuid(value))) {
    throw new TypeError('Attachment storage expects UUIDs')
  }
}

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
    // An empty value means unset too: never the server directory itself.
    const dir = env.get('ATTACHMENTS_DIR') || 'storage/attachments'
    return isAbsolute(dir) ? dir : app.makePath(dir)
  }

  /**
   * Writes a file atomically (temporary name, then rename): a reader or a
   * retry never sees a half-written file.
   */
  async write(userId: string, id: string, bytes: Buffer): Promise<void> {
    assertUuid(userId, id)
    const directory = join(this.root, userId)
    await mkdir(directory, { recursive: true })
    const temporary = join(directory, `.${id}.${randomUUID()}.tmp`)
    try {
      await writeFile(temporary, bytes)
      await rename(temporary, join(directory, id))
    } catch (error) {
      await rm(temporary, { force: true })
      throw error
    }
  }

  /** The file's bytes, or null when it is not on disk. */
  async read(userId: string, id: string): Promise<Buffer | null> {
    assertUuid(userId, id)
    try {
      return await readFile(join(this.root, userId, id))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw error
    }
  }

  /** Whether the file is on disk (a re-upload repairs a missing one). */
  async exists(userId: string, id: string): Promise<boolean> {
    assertUuid(userId, id)
    return access(join(this.root, userId, id)).then(
      () => true,
      () => false
    )
  }

  /** Removes a file; a missing one is fine. */
  async remove(userId: string, id: string): Promise<void> {
    assertUuid(userId, id)
    await rm(join(this.root, userId, id), { force: true })
  }

  /** Users with a directory of files. */
  async userIds(): Promise<string[]> {
    const entries = await orNullIfMissing(readdir(this.root, { withFileTypes: true }))
    return (entries ?? [])
      .filter((entry) => entry.isDirectory() && isUuid(entry.name))
      .map((entry) => entry.name)
  }

  /** The files this class wrote for a user, temporary ones included; anything else is ignored. */
  async list(userId: string): Promise<StoredFile[]> {
    assertUuid(userId)
    const directory = join(this.root, userId)
    const entries = await orNullIfMissing(readdir(directory, { withFileTypes: true }))
    const files: StoredFile[] = []
    for (const { name } of (entries ?? []).filter((entry) => entry.isFile())) {
      if (!isUuid(name) && !temporaryFile.test(name)) continue
      const stats = await orNullIfMissing(stat(join(directory, name)))
      if (stats) files.push({ name, id: isUuid(name) ? name : null, modifiedAt: stats.mtime })
    }
    return files
  }

  /** Removes a file by the name `list` gave; a missing one is fine. */
  async removeFile(userId: string, name: string): Promise<void> {
    assertUuid(userId)
    if (!isUuid(name) && !temporaryFile.test(name)) {
      throw new TypeError('Attachment storage expects a name given by list()')
    }
    await rm(join(this.root, userId, name), { force: true })
  }

  /** Removes every file of a user (account deletion). */
  async removeUser(userId: string): Promise<void> {
    assertUuid(userId)
    await rm(join(this.root, userId), { recursive: true, force: true })
  }
}
