import { randomUUID } from 'node:crypto'
import app from '@adonisjs/core/services/app'
import { configProvider } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { SessionCollection } from '@adonisjs/session'
import type {
  ResolvedSessionConfig,
  SessionStoreWithTaggingContract,
} from '@adonisjs/session/types'
import type User from '#models/user'

/** Session key of the `web` guard (`auth_<guard>`), as the session guard writes it. */
const webGuardKey = 'auth_web'

/** The session store of the tests (memory): the one the HTTP handlers use. */
async function testStore(): Promise<SessionStoreWithTaggingContract> {
  const config = (await configProvider.resolve<ResolvedSessionConfig>(
    app,
    app.config.get('session')
  ))!
  // Outside a request, like `SessionCollection`: the memory store reads no context.
  const noRequest = null as unknown as HttpContext
  return config.stores[config.store](noRequest, config) as SessionStoreWithTaggingContract
}

/**
 * Opens a signed-in session of `user` in the store, tagged as a sign-in
 * tags it, as if made from another device. Answers its id.
 */
export async function seedSignedInSession(user: User): Promise<ReturnType<typeof randomUUID>> {
  const store = await testStore()
  const id = randomUUID()
  await store.write(id, { [webGuardKey]: user.id })
  await store.tag(id, user.id)
  return id
}

/** Whether the session still exists in the store. */
export async function sessionExists(id: string): Promise<boolean> {
  const collection = await app.container.make(SessionCollection)
  return (await collection.get(id)) !== null
}
