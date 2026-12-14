import http from 'node:http'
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

/**
 * Sends a JSON POST to the test server that declares `length` bytes in its
 * `Content-Length` but writes none of them, and resolves with the status.
 * The body parser refuses an oversized body from that header alone and
 * closes the connection: writing the bytes as well races that early answer
 * and fails at random with `write EPIPE`.
 */
export function postDeclaringLength(path: string, length: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = http.request(
      {
        host: process.env.HOST,
        port: process.env.PORT,
        path,
        method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': length },
      },
      (response) => {
        response.resume()
        resolve(response.statusCode ?? 0)
        request.destroy()
      }
    )
    request.on('error', reject)
    request.flushHeaders()
  })
}
