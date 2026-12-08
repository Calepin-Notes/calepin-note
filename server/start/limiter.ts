/*
|--------------------------------------------------------------------------
| Rate limiters (SPEC §9)
|--------------------------------------------------------------------------
|
| Per-IP throttles applied on public auth routes. Failed logins are also
| limited per account inside LoginThrottleService. Sync routes are
| throttled per account (they sit behind the auth middleware).
|
*/

import limiter from '@adonisjs/limiter/services/main'

export const throttleRegistration = limiter.define('registration', (ctx) => {
  return limiter.allowRequests(10).every('1 hour').usingKey(`ip:${ctx.request.ip()}`)
})

export const throttleAuth = limiter.define('auth', (ctx) => {
  return limiter.allowRequests(30).every('1 minute').usingKey(`ip:${ctx.request.ip()}`)
})

export const throttleEmails = limiter.define('emails', (ctx) => {
  return limiter.allowRequests(5).every('15 minutes').usingKey(`ip:${ctx.request.ip()}`)
})

/**
 * Sync engine: a push, then pulls until `has_more` is false, every 30 s
 * and 2 s after typing. 120 requests a minute leaves ample room.
 */
export const throttleSync = limiter.define('sync', (ctx) => {
  return limiter
    .allowRequests(120)
    .every('1 minute')
    .usingKey(`user:${ctx.auth.getUserOrFail().id}`)
})
