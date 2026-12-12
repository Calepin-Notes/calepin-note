import { inject } from '@adonisjs/core'
import { HttpContext } from '@adonisjs/core/http'
import { SessionCollection } from '@adonisjs/session'
import type User from '#models/user'
import { otherSessionIds } from '#helpers/sessions'

/**
 * The sessions of an account, through the session store's tagging
 * (AdonisJS session tags, supported by the database and memory stores).
 * Every sign-in tags its session with the user id, so that a password
 * change can close the account's other sessions without touching the
 * one that made it. With a store that cannot tag (cookie), nothing is
 * tagged and nothing can be closed.
 */
@inject()
export default class UserSessions {
  constructor(
    private ctx: HttpContext,
    private collection: SessionCollection
  ) {}

  /** Tags the session of the current request as the user's (right after sign-in). */
  async tagCurrent(user: User): Promise<void> {
    if (!this.ctx.session.supportsTagging()) return
    await this.ctx.session.tag(user.id)
  }

  /**
   * Forgets that the current session is the user's (at sign-out): the
   * session lives on, signed out, and must not be closed with the user's.
   */
  async untagCurrent(user: User): Promise<void> {
    if (!this.ctx.session.supportsTagging()) return
    await this.ctx.session.untag(user.id)
  }

  /** Closes every session of the user except the current one. */
  async signOutOthers(user: User): Promise<void> {
    if (!this.collection.supportsTagging()) return
    const sessions = await this.collection.tagged(user.id)
    const ids = otherSessionIds(sessions, this.ctx.session.sessionId)
    await Promise.all(ids.map((id) => this.collection.destroy(id)))
  }
}
