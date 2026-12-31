import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import app from '@adonisjs/core/services/app'
import db from '@adonisjs/lucid/services/db'
import Note from '#models/note'
import type User from '#models/user'
import ToolRunner, { type ToolCallSpec } from '#mcp/tool_runner'
import OwnedRepository from '#services/owned_repository'
import SyncPushService from '#services/sync_push_service'
import { setupHttpGroup } from '#tests/utils/http'
import { createAgentToken, toolData } from '#tests/utils/agents'
import { mutation, notePayload, waitForSyncLockWaiter } from '#tests/utils/sync'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'

const readCall: ToolCallSpec = { tool: 'search_notes', action: 'read', writes: false }
const writeCall: ToolCallSpec = { tool: 'create_note', action: 'write', writes: true }

/**
 * A tool call that counts the user's notes, stops inside its transaction
 * until released, then counts them again.
 */
async function pausedCall(user: User, spec: ToolCallSpec) {
  const { id: tokenId } = await createAgentToken(user, { name: 'agent' })
  const runner = await app.container.make(ToolRunner)
  let release!: () => void
  let reportStart!: () => void
  const released = new Promise<void>((resolve) => (release = resolve))
  const started = new Promise<void>((resolve) => (reportStart = resolve))
  const done = runner.run(
    { user, tokenId, tokenName: 'agent', canWrite: true },
    spec,
    async (trx) => {
      const countNotes = async () => {
        const notes = await new OwnedRepository(Note, user.id, trx).query()
        return notes.length
      }
      const before = await countNotes()
      reportStart()
      await released
      return { data: { before, after: await countNotes() }, noteId: null }
    }
  )
  return { tokenId, release, started, done }
}

/** Pushes a new note, as the user's apps do. */
async function pushNote(user: User, notebookId: string) {
  const pusher = await app.container.make(SyncPushService)
  const id = uuidv7()
  return pusher.push(user, [mutation({ entity: 'notes', id, data: notePayload(id, notebookId) })])
}

/** Resolves with `blocked` when `work` has not settled after `timeoutMs`. */
async function settledOrBlocked<T>(work: Promise<T>, timeoutMs = 2000): Promise<T | 'blocked'> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<'blocked'>((resolve) => {
    timer = setTimeout(() => resolve('blocked'), timeoutMs)
  })
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer))
}

function activityOf(user: User) {
  return db.from('agent_activity').where('user_id', user.id)
}

// Functional suite: the call and the push must run on two connections and
// commit, which a global test transaction would prevent.
test.group('MCP tool calls and the sync lock', (group) => {
  setupHttpGroup(group)

  test('a read in progress does not block a push of the same user', async ({ assert, cleanup }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const call = await pausedCall(user, readCall)
    let push: ReturnType<typeof pushNote> | undefined
    // Never leave a transaction open when an assertion fails.
    cleanup(async () => {
      call.release()
      await Promise.all([call.done, push])
    })
    await call.started

    push = pushNote(user, notebook.id)
    const pushed = await settledOrBlocked(push)

    assert.notEqual(pushed, 'blocked')
    const [mutationResult] = await push
    assert.equal(mutationResult!.status, 'accepted')
    assert.lengthOf(await activityOf(user), 0)

    call.release()
    const result = await call.done
    const [activity] = await activityOf(user)
    const note = await db.from('notes').where('user_id', user.id).firstOrFail()
    assert.isNotTrue(result.isError)
    assert.include(activity, { tool: 'search_notes', action: 'read' })
    assert.isAbove(activity.sync_seq, note.sync_seq)
  })

  test('the queries of a read see one snapshot, whatever is pushed meanwhile', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const call = await pausedCall(user, readCall)
    await call.started

    const push = pushNote(user, notebook.id)
    const pushed = await settledOrBlocked(push)
    call.release()
    const [result] = await Promise.all([call.done, push])

    assert.notEqual(pushed, 'blocked')
    assert.deepEqual(toolData(result), { before: 0, after: 0 })
  })

  test('a token revoked during a read gets neither the data nor an activity row', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const call = await pausedCall(user, readCall)
    await call.started

    const revocation = db.from('auth_access_tokens').where('id', call.tokenId).delete().exec()
    const revoked = await settledOrBlocked(revocation)
    call.release()
    const [result] = await Promise.all([call.done, revocation])

    assert.notEqual(revoked, 'blocked')
    assert.isTrue(result.isError)
    assert.sameMembers(Object.keys(toolData(result)), ['error', 'message'])
    assert.equal(toolData(result).error, 'E_TOKEN_REVOKED')
    assert.lengthOf(await activityOf(user), 0)
  })

  test('a write in progress still holds back the pushes of the same user', async ({
    assert,
    cleanup,
  }) => {
    const user = await UserFactory.create()
    const notebook = await NotebookFactory.merge({ userId: user.id }).create()
    const call = await pausedCall(user, writeCall)
    cleanup(async () => {
      call.release()
      await call.done
    })
    await call.started

    const push = pushNote(user, notebook.id)
    await waitForSyncLockWaiter()
    const notesWhileWriting = await db.from('notes').where('user_id', user.id)
    call.release()
    const [[result]] = await Promise.all([push, call.done])
    const [activity] = await activityOf(user)
    const note = await db.from('notes').where('user_id', user.id).firstOrFail()

    assert.lengthOf(notesWhileWriting, 0)
    assert.equal(result!.status, 'accepted')
    assert.isBelow(activity.sync_seq, note.sync_seq)
  })
})
