import { test } from '@japa/runner'
import { v7 as uuidv7 } from 'uuid'
import db from '@adonisjs/lucid/services/db'
import type { ApiClient } from '@japa/api-client'
import { expectedUserHeader, syncErrorCodes } from '@calepin/shared'
import type User from '#models/user'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NoteFactory } from '#database/factories/note_factory'
import { NoteRevisionFactory } from '#database/factories/note_revision_factory'
import { countRows, mutation, notebookPayload } from '#tests/utils/sync'

/**
 * Every guarded route, called as `user` with a chosen header value
 * (undefined: no header at all).
 */
async function guardedRequests(client: ApiClient, user: User) {
  const note = await NoteFactory.merge({ userId: user.id }).create()
  const revision = await NoteRevisionFactory.merge({ userId: user.id, noteId: note.id }).create()
  const notebookId = uuidv7()
  const routes = {
    'sync.push': () =>
      client.post('/api/sync/push').json({
        mutations: [
          mutation({ entity: 'notebooks', id: notebookId, data: notebookPayload(notebookId) }),
        ],
      }),
    'sync.pull': () => client.get('/api/sync/pull'),
    'notes.revisions.index': () => client.get(`/api/notes/${note.id}/revisions`),
    'notes.revisions.show': () => client.get(`/api/notes/${note.id}/revisions/${revision.id}`),
    'notes.revisions.restore': () =>
      client.post(`/api/notes/${note.id}/revisions/${revision.id}/restore`),
  }
  const requests = Object.entries(routes).map(([name, build]) => ({
    name,
    send: (header: string | undefined) => {
      const request = build().loginAs(user)
      return header === undefined ? request : request.header(expectedUserHeader, header)
    },
  }))
  return { requests, pushedNotebookId: notebookId }
}

async function notebookExists(id: string): Promise<boolean> {
  return Boolean(await db.from('notebooks').where('id', id).first())
}

interface ErrorBody {
  code: string
  message: string
}

test.group('Expected user guard on sync and revision routes', (group) => {
  setupHttpGroup(group)

  test('a request without the expected-user header answers 409 and does nothing', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const { requests, pushedNotebookId } = await guardedRequests(client, user)

    for (const request of requests) {
      const response = await request.send(undefined)

      assert.equal(response.status(), 409, request.name)
      assert.equal(
        (response.body() as unknown as ErrorBody).code,
        syncErrorCodes.sessionUserMismatch,
        request.name
      )
    }
    assert.isFalse(await notebookExists(pushedNotebookId))
    assert.equal(await countRows('sync_mutations', user.id), 0)
    const note = await db.from('notes').where('user_id', user.id).first()
    assert.equal(note.revision, 1)
  })

  test('a header naming another user (tab signed in as someone else) answers 409', async ({
    client,
    assert,
  }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const { requests, pushedNotebookId } = await guardedRequests(client, bob!)

    for (const request of requests) {
      const response = await request.send(alice!.id)

      assert.equal(response.status(), 409, request.name)
      const body = response.body() as unknown as ErrorBody
      assert.equal(body.code, syncErrorCodes.sessionUserMismatch, request.name)
      assert.isString(body.message)
    }
    assert.isFalse(await notebookExists(pushedNotebookId))
    assert.equal(await countRows('sync_mutations', bob!.id), 0)
  })

  test('a header naming the session user lets every route work', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const { requests, pushedNotebookId } = await guardedRequests(client, user)

    for (const request of requests) {
      const response = await request.send(user.id.toUpperCase())

      assert.equal(response.status(), 200, request.name)
    }
    assert.isTrue(await notebookExists(pushedNotebookId))
  })

  test('the session check comes first: no session answers 401', async ({ client }) => {
    const response = await client.get('/api/sync/pull')

    response.assertStatus(401)
  })
})
