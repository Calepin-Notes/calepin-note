import { test } from '@japa/runner'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import app from '@adonisjs/core/services/app'
import AttachmentStorage from '#services/attachment_storage'
import EntityWriteService from '#services/entity_write_service'
import AgentAttachmentService from '#services/agent_attachment_service'
import type { AgentCaller } from '#types/agents'
import type User from '#models/user'
import db from '@adonisjs/lucid/services/db'
import {
  attachmentErrorCodes,
  maxAttachmentBytes,
  maxProAttachmentBytes,
  noteErrorCodes,
} from '@calepin/shared'
import { setupHttpGroup } from '#tests/utils/http'
import { imageBytes, sha256Of } from '#tests/utils/attachments'
import { callTool, captureBroadcasts, connectAgent, createAgentToken } from '#tests/utils/agents'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { AttachmentFactory } from '#database/factories/attachment_factory'
import { planCatalogue } from '#constants/plans'
import { maxAgentImageBytes } from '#constants/attachments'

const freeStorageQuota = planCatalogue.free.storageQuotaBytes

async function agentSetup(ability: 'read' | 'read_write' = 'read_write', owner?: User) {
  const user = owner ?? (await UserFactory.create())
  const notebook = await NotebookFactory.merge({ userId: user.id, isDefault: true }).create()
  const note = await NoteFactory.merge({ userId: user.id, notebookId: notebook.id }).create()
  const { secret } = await createAgentToken(user, { ability, name: 'laptop agent' })
  const agent = await connectAgent(secret)
  return { user, note, agent }
}

async function filesUnder(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true }).catch(() => [])
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .sort()
}

async function activityOf(userId: string) {
  return db.from('agent_activity').where('user_id', userId).orderBy('sync_seq')
}

test.group('MCP: add_attachment', (group) => {
  setupHttpGroup(group)

  test('stores an image on the note without touching the note', async ({ assert }) => {
    const { user, note, agent } = await agentSetup()
    const bytes = imageBytes('image/png', 300)

    const { data, isError } = await callTool(agent, 'add_attachment', {
      note_id: note.id,
      filename: 'plan.png',
      data: bytes.toString('base64'),
    })

    assert.isFalse(isError)
    assert.deepInclude(data, {
      note_id: note.id,
      filename: 'plan.png',
      mime_type: 'image/png',
      size_bytes: 300,
      sha256: sha256Of(bytes),
    })
    const row = await db.from('attachments').where('id', data.id).firstOrFail()
    assert.equal(row.user_id, user.id)
    const noteRow = await db.from('notes').where('id', note.id).firstOrFail()
    assert.equal(noteRow.revision, note.revision)
    assert.equal(noteRow.sync_seq, note.syncSeq)
    assert.equal(noteRow.agent_unread, note.agentUnread)
    await agent.close()
  })

  test('adding the same image twice returns the first attachment', async ({ assert }) => {
    const { note, agent } = await agentSetup()
    const args = {
      note_id: note.id,
      filename: 'plan.png',
      data: imageBytes('image/png', 300).toString('base64'),
    }

    const first = await callTool(agent, 'add_attachment', args)
    const second = await callTool(agent, 'add_attachment', { ...args, filename: 'again.png' })

    assert.isFalse(second.isError)
    assert.equal(second.data.id, first.data.id)
    assert.equal(second.data.filename, 'plan.png')
    assert.lengthOf(await db.from('attachments'), 1)
    await agent.close()
  })

  test('the same image on another note is stored again', async ({ assert }) => {
    const { user, note, agent } = await agentSetup()
    const other = await NoteFactory.merge({ userId: user.id }).create()
    const data = imageBytes('image/png', 300).toString('base64')

    await callTool(agent, 'add_attachment', { note_id: note.id, filename: 'a.png', data })
    await callTool(agent, 'add_attachment', { note_id: other.id, filename: 'a.png', data })

    assert.lengthOf(await db.from('attachments'), 2)
    await agent.close()
  })

  test('leaves no file on disk when the transaction fails after the file was written', async ({
    assert,
  }) => {
    const { user, note, agent } = await agentSetup()
    const storage = await app.container.make(AttachmentStorage)
    const writer = await app.container.make(EntityWriteService)
    const service = await app.container.make(AgentAttachmentService)
    const caller = { user } as AgentCaller
    const before = await filesUnder(storage.root)

    await writer
      .transaction(user.id, async (trx) => {
        await service.add(trx, caller, {
          noteId: note.id,
          filename: 'a.png',
          bytes: imageBytes('image/png', 200),
        })
        throw new Error('rollback')
      })
      .catch(() => null)
    await new Promise((resolve) => setTimeout(resolve, 50))

    assert.deepEqual(await filesUnder(storage.root), before)
    assert.lengthOf(await db.from('attachments'), 0)
    await agent.close()
  })

  test('detects the type from the bytes, not from the agent', async ({ assert }) => {
    const { note, agent } = await agentSetup()

    const { data } = await callTool(agent, 'add_attachment', {
      note_id: note.id,
      filename: 'photo.png',
      data: imageBytes('image/jpeg').toString('base64'),
    })

    assert.equal(data.mime_type, 'image/jpeg')
    await agent.close()
  })

  test('logs the activity as a write and signals the apps', async ({ assert }) => {
    const { user, note, agent } = await agentSetup()
    const broadcasts = captureBroadcasts()

    await callTool(agent, 'add_attachment', {
      note_id: note.id,
      filename: 'a.png',
      data: imageBytes().toString('base64'),
    })
    await broadcasts.stop()

    const [row] = await activityOf(user.id)
    assert.deepInclude(row, {
      token_name: 'laptop agent',
      tool: 'add_attachment',
      action: 'write',
      note_id: note.id,
    })
    assert.isTrue(broadcasts.messages.some((message) => message.payload.type === 'changed'))
    await agent.close()
  })

  test('is not offered to a read token', async ({ assert }) => {
    const { note, agent } = await agentSetup('read')

    await assert.rejects(
      () =>
        agent.callTool({
          name: 'add_attachment',
          arguments: { note_id: note.id, filename: 'a.png', data: imageBytes().toString('base64') },
        }),
      /Tool add_attachment not found/
    )

    assert.lengthOf(await db.from('attachments'), 0)
    await agent.close()
  })

  test('answers like a missing note for a note of another user', async ({ assert }) => {
    const { agent } = await agentSetup()
    const other = await UserFactory.create()
    const foreign = await NoteFactory.merge({ userId: other.id }).create()

    const { data, isError } = await callTool(agent, 'add_attachment', {
      note_id: foreign.id,
      filename: 'a.png',
      data: imageBytes().toString('base64'),
    })

    assert.isTrue(isError)
    assert.equal(data.error, noteErrorCodes.noteNotFound)
    assert.lengthOf(await db.from('attachments'), 0)
    await agent.close()
  })

  test('refuses a file over 1 MB', async ({ assert }) => {
    const { user, note, agent } = await agentSetup()

    // The base64 length limit refuses it before decoding.
    const result = await agent
      .callTool({
        name: 'add_attachment',
        arguments: {
          note_id: note.id,
          filename: 'big.png',
          data: imageBytes('image/png', maxAttachmentBytes + 1).toString('base64'),
        },
      })
      .catch((error: Error) => error)

    const failed = result instanceof Error || (result as { isError?: boolean }).isError === true
    assert.isTrue(failed)
    assert.lengthOf(await db.from('attachments'), 0)
    assert.lengthOf(await activityOf(user.id), 0)
    await agent.close()
  })

  test('accepts a file of exactly 1 MB', async ({ assert }) => {
    const { note, agent } = await agentSetup()

    const { isError } = await callTool(agent, 'add_attachment', {
      note_id: note.id,
      filename: 'edge.png',
      data: imageBytes('image/png', maxAttachmentBytes).toString('base64'),
    })

    assert.isFalse(isError)
    await agent.close()
  })

  test('accepts a file of 10 MB on the paid plan, and says its limit', async ({ assert }) => {
    const { note, agent } = await agentSetup('read_write', await UserFactory.apply('pro').create())

    const { tools } = await agent.listTools()
    const { isError } = await callTool(agent, 'add_attachment', {
      note_id: note.id,
      filename: 'large.png',
      data: imageBytes('image/png', maxProAttachmentBytes).toString('base64'),
    })

    const tool = tools.find(({ name }) => name === 'add_attachment')
    assert.include(JSON.stringify(tool?.inputSchema), `at most ${10 * 1024 ** 2} bytes`)
    assert.isFalse(isError)
    await agent.close()
  })

  test('refuses bytes that are not an accepted image', async ({ assert }) => {
    const { note, agent } = await agentSetup()

    const { data, isError } = await callTool(agent, 'add_attachment', {
      note_id: note.id,
      filename: 'script.png',
      data: Buffer.from('<svg onload="x()"></svg>').toString('base64'),
    })

    assert.isTrue(isError)
    assert.equal(data.error, attachmentErrorCodes.unsupportedType)
    assert.lengthOf(await db.from('attachments'), 0)
    await agent.close()
  })

  test('refuses data that is not base64', async ({ assert }) => {
    const { note, agent } = await agentSetup()

    const result = await agent
      .callTool({
        name: 'add_attachment',
        arguments: { note_id: note.id, filename: 'a.png', data: 'data:image/png;base64,AAAA' },
      })
      .catch((error: Error) => error)

    const failed = result instanceof Error || (result as { isError?: boolean }).isError === true
    assert.isTrue(failed)
    assert.lengthOf(await db.from('attachments'), 0)
    await agent.close()
  })

  test('refuses a file that would exceed the storage quota', async ({ assert }) => {
    const { user, note, agent } = await agentSetup()
    await AttachmentFactory.merge({
      userId: user.id,
      noteId: note.id,
      sizeBytes: maxAttachmentBytes,
    }).createMany(freeStorageQuota / maxAttachmentBytes)

    const { data, isError } = await callTool(agent, 'add_attachment', {
      note_id: note.id,
      filename: 'a.png',
      data: imageBytes('image/png', 200).toString('base64'),
    })

    assert.isTrue(isError)
    assert.equal(data.error, attachmentErrorCodes.quotaExceeded)
    assert.lengthOf(await db.from('attachments'), freeStorageQuota / maxAttachmentBytes)
    await agent.close()
  })
})

test.group('MCP: list_attachments and read_attachment', (group) => {
  setupHttpGroup(group)

  test('lists the attachments of a note, without deleted ones', async ({ assert }) => {
    const { user, note, agent } = await agentSetup('read')
    const live = await AttachmentFactory.merge({ userId: user.id, noteId: note.id }).create()
    await AttachmentFactory.apply('deleted').merge({ userId: user.id, noteId: note.id }).create()

    const { data, isError } = await callTool(agent, 'list_attachments', { note_id: note.id })

    assert.isFalse(isError)
    assert.deepEqual(
      data.attachments.map((item: { id: string }) => item.id),
      [live.id]
    )
    assert.sameMembers(Object.keys(data.attachments[0]), [
      'id',
      'note_id',
      'filename',
      'mime_type',
      'size_bytes',
      'sha256',
    ])
    const [row] = await activityOf(user.id)
    assert.deepInclude(row, { tool: 'list_attachments', action: 'read', note_id: note.id })
    await agent.close()
  })

  test('reads an image back as base64 with its type', async ({ assert }) => {
    const { user, note, agent } = await agentSetup()
    const bytes = imageBytes('image/gif', 120)
    const { data: added } = await callTool(agent, 'add_attachment', {
      note_id: note.id,
      filename: 'g.gif',
      data: bytes.toString('base64'),
    })

    const result = (await agent.callTool({
      name: 'read_attachment',
      arguments: { id: added.id },
    })) as { isError?: boolean; content: Array<{ type: string; data?: string; mimeType?: string }> }

    assert.isNotTrue(result.isError)
    const image = result.content.find((block) => block.type === 'image')
    assert.equal(image?.mimeType, 'image/gif')
    assert.isTrue(Buffer.from(image!.data!, 'base64').equals(bytes))
    const rows = await activityOf(user.id)
    assert.deepInclude(rows.at(-1), { tool: 'read_attachment', action: 'read', note_id: note.id })
    await agent.close()
  })

  test('gives only the metadata of an image too large for a model', async ({ assert }) => {
    const { note, agent } = await agentSetup('read_write', await UserFactory.apply('pro').create())
    const read = async (size: number) => {
      const { data: added } = await callTool(agent, 'add_attachment', {
        note_id: note.id,
        filename: 'large.png',
        data: imageBytes('image/png', size).toString('base64'),
      })
      const result = (await agent.callTool({
        name: 'read_attachment',
        arguments: { id: added.id },
      })) as { isError?: boolean; content: Array<{ type: string; text?: string }> }
      return {
        isError: result.isError ?? false,
        types: result.content.map((block) => block.type),
        data: JSON.parse(result.content[0]!.text!),
      }
    }

    const largest = await read(maxAgentImageBytes)
    const over = await read(maxAgentImageBytes + 1)

    assert.deepEqual(largest.types, ['text', 'image'])
    assert.notProperty(largest.data, 'image_omitted')
    assert.isFalse(over.isError)
    assert.deepEqual(over.types, ['text'])
    assert.deepInclude(over.data, { image_omitted: true, size_bytes: maxAgentImageBytes + 1 })
    await agent.close()
  })

  test('answers not found for an attachment of another user', async ({ assert }) => {
    const { agent } = await agentSetup('read')
    const other = await UserFactory.create()
    const foreign = await AttachmentFactory.merge({ userId: other.id }).create()

    const missing = await callTool(agent, 'read_attachment', {
      id: '0190c0de-0000-7000-8000-00000000ffff',
    })
    const result = await callTool(agent, 'read_attachment', { id: foreign.id })

    assert.isTrue(result.isError)
    assert.equal(result.data.error, attachmentErrorCodes.notFound)
    assert.deepEqual(result, missing)
    await agent.close()
  })

  test('answers not found when listing the attachments of a foreign note', async ({ assert }) => {
    const { agent } = await agentSetup('read')
    const other = await UserFactory.create()
    const foreign = await NoteFactory.merge({ userId: other.id }).create()
    await AttachmentFactory.merge({ userId: other.id, noteId: foreign.id }).create()

    const { data, isError } = await callTool(agent, 'list_attachments', { note_id: foreign.id })

    assert.isTrue(isError)
    assert.equal(data.error, noteErrorCodes.noteNotFound)
    await agent.close()
  })
})
