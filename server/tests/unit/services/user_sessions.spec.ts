import { test } from '@japa/runner'
import type { HttpContext } from '@adonisjs/core/http'
import type { SessionCollection } from '@adonisjs/session'
import User from '#models/user'
import UserSessions from '#services/user_sessions'

interface FakeStore {
  tagging: boolean
  tags: Map<string, string>
  destroyed: string[]
}

/** A request whose session is `current`, over a store holding `tags` (session id → user id). */
function makeSessions(store: FakeStore, current: string): UserSessions {
  const session = {
    sessionId: current,
    supportsTagging: () => store.tagging,
    tag: async (userId: string) => void store.tags.set(current, userId),
    untag: async () => void store.tags.delete(current),
  }
  const collection = {
    supportsTagging: () => store.tagging,
    tagged: async (userId: string) =>
      [...store.tags].filter(([, owner]) => owner === userId).map(([id]) => ({ id, data: {} })),
    destroy: async (id: string) => void store.destroyed.push(id),
  }
  return new UserSessions(
    { session } as unknown as HttpContext,
    collection as unknown as SessionCollection
  )
}

const user = new User().merge({ id: 'user-1' })

test.group('UserSessions', () => {
  test('tags the current session with the user id', async ({ assert }) => {
    const store: FakeStore = { tagging: true, tags: new Map(), destroyed: [] }

    await makeSessions(store, 'current').tagCurrent(user)

    assert.equal(store.tags.get('current'), 'user-1')
  })

  test('untags the current session', async ({ assert }) => {
    const store: FakeStore = {
      tagging: true,
      tags: new Map([['current', 'user-1']]),
      destroyed: [],
    }

    await makeSessions(store, 'current').untagCurrent(user)

    assert.isFalse(store.tags.has('current'))
  })

  test('closes the other sessions of the user, not the current one nor others', async ({
    assert,
  }) => {
    const tags = new Map([
      ['current', 'user-1'],
      ['phone', 'user-1'],
      ['stranger', 'user-2'],
    ])
    const store: FakeStore = { tagging: true, tags, destroyed: [] }

    await makeSessions(store, 'current').signOutOthers(user)

    assert.deepEqual(store.destroyed, ['phone'])
  })

  test('does nothing with a store that cannot tag', async ({ assert }) => {
    const store: FakeStore = { tagging: false, tags: new Map([['phone', 'user-1']]), destroyed: [] }
    const sessions = makeSessions(store, 'current')

    await sessions.tagCurrent(user)
    await sessions.signOutOthers(user)

    assert.deepEqual(store.destroyed, [])
    assert.isFalse(store.tags.has('current'))
  })
})
