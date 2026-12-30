import type { Readable } from 'node:stream'
import app from '@adonisjs/core/services/app'
import type { ApiClient } from '@japa/api-client'
import { strFromU8, unzipSync } from 'fflate'
import type { AccountExportManifest } from '@calepin/shared'
import type User from '#models/user'
import AttachmentStorage from '#services/attachment_storage'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { TagFactory } from '#database/factories/tag_factory'
import { NoteTagFactory } from '#database/factories/note_tag_factory'
import { TemplateFactory } from '#database/factories/template_factory'
import { AssistantPromptFactory } from '#database/factories/assistant_prompt_factory'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { SharedNoteFactory } from '#database/factories/shared_note_factory'
import { AgentActivityFactory } from '#database/factories/agent_activity_factory'
import { createAgentToken } from '#tests/utils/agents'
import { imageBytes } from '#tests/utils/attachments'

/** Entries of an archive by path (directories end with « / » and are empty). */
export type ArchiveEntries = Record<string, Uint8Array>

/** Reads a stream to its end. */
export async function readStream(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer))
  return Buffer.concat(chunks)
}

export function unzip(bytes: Buffer): ArchiveEntries {
  return unzipSync(new Uint8Array(bytes))
}

export function entryText(entries: ArchiveEntries, path: string): string {
  const bytes = entries[path]
  if (!bytes) throw new Error(`No entry ${path} in the archive`)
  return strFromU8(bytes)
}

export function manifestOf(entries: ArchiveEntries): AccountExportManifest {
  return JSON.parse(entryText(entries, 'account.json')) as AccountExportManifest
}

/**
 * `GET /api/export` as `user`, the ZIP body kept as raw bytes (the API
 * client only parses JSON and text).
 */
export function exportAs(client: ApiClient, user: User) {
  const request = client.get('/api/export').loginAs(user)
  request.request.buffer(true).parse((response, done) => {
    const chunks: Buffer[] = []
    response.on('data', (chunk: Buffer) => chunks.push(chunk))
    response.on('end', () => done(null, Buffer.concat(chunks)))
  })
  return request
}

/**
 * Raw bytes of an `exportAs` response. The route streams its archive, so the
 * typed client infers a `void` body: check the parsed value instead of casting.
 */
export function archiveBytes(response: { body(): unknown }): Buffer {
  const body = response.body()
  if (!Buffer.isBuffer(body)) {
    throw new TypeError('The export response body was not read as raw bytes')
  }
  return body
}

/** Entries of the archive `GET /api/export` answers to `user`. */
export async function exportEntriesAs(client: ApiClient, user: User): Promise<ArchiveEntries> {
  const response = await exportAs(client, user)
  return unzip(archiveBytes(response))
}

/** Reads a whole archive stream and unzips it. */
export async function unzipStream(stream: Readable): Promise<ArchiveEntries> {
  return unzip(await readStream(stream))
}

/** What `seedExportableAccount` created. */
export interface SeededAccount {
  notebookId: string
  noteId: string
  trashedNoteId: string
  attachmentId: string
  attachmentBytes: Buffer
  tokenName: string
}

/**
 * An account with one of everything the export carries: a notebook « Work »
 * holding the note « Plan » (tag « idea », an image with its file, a
 * revision, a public link), a trashed note with its own image, a template,
 * a prompt of the AI assistant,
 * an MCP token and an agent call.
 */
export async function seedExportableAccount(user: User, fill = 7): Promise<SeededAccount> {
  const userId = user.id
  const notebook = await NotebookFactory.merge({ userId, name: 'Work' }).create()
  const note = await NoteFactory.merge({
    userId,
    notebookId: notebook.id,
    title: 'Plan',
    body: '# Goals\n',
  }).create()
  const trashed = await NoteFactory.merge({
    userId,
    notebookId: notebook.id,
    title: 'Old',
    trashedAt: note.createdAt,
  }).create()
  const tag = await TagFactory.merge({ userId, name: 'idea' }).create()
  await NoteTagFactory.merge({ userId, noteId: note.id, tagId: tag.id }).create()
  await TemplateFactory.merge({ userId, title: 'Daily' }).create()
  await AssistantPromptFactory.merge({ userId, name: 'Translate' }).create()
  const bytes = imageBytes('image/png', 300, fill)
  const attachment = await AttachmentFactory.merge({
    userId,
    noteId: note.id,
    filename: 'shot.png',
    sizeBytes: bytes.length,
  }).create()
  const trashedAttachment = await AttachmentFactory.merge({ userId, noteId: trashed.id }).create()
  const storage = await app.container.make(AttachmentStorage)
  await storage.write(userId, attachment.id, bytes)
  await storage.write(userId, trashedAttachment.id, bytes)
  await NoteRevisionFactory.merge({ userId, noteId: note.id, title: 'Plan', body: 'v1' }).create()
  await SharedNoteFactory.merge({ userId, noteId: note.id }).create()
  const tokenName = `agent of ${user.email}`
  const token = await createAgentToken(user, { name: tokenName })
  await AgentActivityFactory.merge({
    userId,
    tokenId: token.id,
    tokenName,
    noteId: note.id,
  }).create()
  return {
    notebookId: notebook.id,
    noteId: note.id,
    trashedNoteId: trashed.id,
    attachmentId: attachment.id,
    attachmentBytes: bytes,
    tokenName,
  }
}
