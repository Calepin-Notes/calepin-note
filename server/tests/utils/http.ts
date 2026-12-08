import type { Group } from '@japa/runner/core'
import mail from '@adonisjs/mail/services/main'
import limiter from '@adonisjs/limiter/services/main'
import { truncateDb } from '#tests/utils/db'

let currentFake: ReturnType<typeof mail.fake> | null = null

/**
 * Fake mailer of the running test. Calling `mail.fake()` again would reset
 * the captured messages, so tests read it from here.
 */
export function fakeMailer(): ReturnType<typeof mail.fake> {
  if (!currentFake) {
    throw new Error('setupHttpGroup() must run before using fakeMailer()')
  }
  return currentFake
}

/**
 * Standard isolation for HTTP tests: clean tables, reset rate limits and
 * capture e-mails instead of sending them.
 */
export function setupHttpGroup(group: Group) {
  group.each.setup(async () => {
    await truncateDb()
    await limiter.clear()
    currentFake = mail.fake()
    return () => {
      mail.restore()
      currentFake = null
    }
  })
}
