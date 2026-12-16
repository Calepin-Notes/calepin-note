/*
|--------------------------------------------------------------------------
| Rate limiters (SPEC §9)
|--------------------------------------------------------------------------
|
| Per-IP throttles applied on public auth routes. Failed logins are also
| limited per account inside LoginService, and two-factor codes inside
| TwoFactorService. Sync and revision
| routes are throttled per account (they sit behind the auth middleware)
| and per IP, so that many accounts driven from one address stay bounded.
| The per-account limits of sync, MCP and token creation come from the
| account's plan (`PlanService`); per-IP limits are the same for everyone.
|
| SPEC §9 coverage (per account / per IP):
| - registration: per IP only, there is no account yet;
| - sign-in: per IP here, failed attempts per account in LoginService,
|   two-factor codes per IP here and per account in TwoFactorService;
| - sync: per account (push, pull) and per IP;
| - MCP: per IP before the token check, per account after it.
|
*/

import app from '@adonisjs/core/services/app'
import limiter from '@adonisjs/limiter/services/main'
import env from '#start/env'
import type User from '#models/user'
import PlanService from '#services/plan_service'
import type { PlanRateLimits } from '#types/plans'

/**
 * Accounts one IP address may create per hour. Raised only by the end-to-end
 * run in CI, which signs up more accounts than a person ever would.
 */
export const registrationLimitPerHour = env.get('REGISTRATION_LIMIT_PER_HOUR') ?? 10

export const throttleRegistration = limiter.define('registration', (ctx) => {
  return limiter
    .allowRequests(registrationLimitPerHour)
    .every('1 hour')
    .usingKey(`ip:${ctx.request.ip()}`)
})

/**
 * Requests per minute an IP may send to sign-in, e-mail confirmation and
 * password reset. Raised only by the end-to-end run, whose parallel workers
 * all share one address.
 */
export const authLimitPerMinute = env.get('AUTH_LIMIT_PER_MINUTE') ?? 30

export const throttleAuth = limiter.define('auth', (ctx) => {
  return limiter
    .allowRequests(authLimitPerMinute)
    .every('1 minute')
    .usingKey(`ip:${ctx.request.ip()}`)
})

/** Mails (forgotten password, confirmation again) an IP may ask for per 15 minutes; raised like `authLimitPerMinute`. */
export const emailsLimitPer15Minutes = env.get('EMAILS_LIMIT_PER_15_MINUTES') ?? 5

export const throttleEmails = limiter.define('emails', (ctx) => {
  return limiter
    .allowRequests(emailsLimitPer15Minutes)
    .every('15 minutes')
    .usingKey(`ip:${ctx.request.ip()}`)
})

/**
 * Requests allowed per minute on the sync and revision routes, per IP and
 * for the per-account limits that do not depend on the plan. Exported
 * for the tests, which fill a limiter instead of sending thousands of
 * requests.
 */
export const apiRateLimits = {
  /** Every sync request of an address, all accounts together. */
  syncPerIp: 1200,
  /** Uploads, downloads and deletions: a note with many images loads them all at once. */
  attachmentsPerUser: 300,
  attachmentsPerIp: 1200,
  /**
   * Public links (no account: per IP only). A page asks for the note once,
   * then for all of its images at once.
   */
  publicSharePerIp: 120,
  publicShareAttachmentsPerIp: 600,
  revisionsPerUser: 60,
  revisionsPerIp: 300,
  /** Token and account management requests of an address. */
  tokensPerIp: 300,
  accountPerUser: 30,
  /**
   * Two-factor codes (sign-in and account routes) sent by an address, all
   * accounts together. Wrong ones are also counted per account
   * (`twoFactorAttempts`, TwoFactorService). Raised only by the end-to-end
   * run, whose two-factor journey sends more than a person would.
   */
  twoFactorPerIp: env.get('TWO_FACTOR_LIMIT_PER_MINUTE') ?? 10,
  /** MCP requests of an address, all accounts together. */
  mcpPerIp: 600,
  /**
   * Page title lookups (one per pasted URL): each one makes the server
   * fetch a page, so the budget is small.
   */
  urlTitlePerUser: 30,
  urlTitlePerIp: 60,
  /**
   * Activity statistics: each call scans a page of the note history. A
   * first load asks page after page, later ones once per visit.
   */
  statsPerUser: 30,
  statsPerIp: 60,
  /**
   * Full account exports per account and per hour (`accountExportWindow`):
   * each one reads the whole account and its files. Could move to
   * `PlanService` once plans scale limits.
   */
  accountExportsPerHour: 5,
} as const

export const rateLimitWindow = '1 minute'

/** Window of `apiRateLimits.accountExportsPerHour`. */
export const accountExportWindow = '1 hour'

/**
 * Per-account rate limits of the user's plan. Resolved per request from the
 * container, so that tests can swap `PlanService`.
 */
async function planRateLimits(user: User): Promise<PlanRateLimits> {
  const plans = await app.container.make(PlanService)
  return plans.rateLimitsOf(user)
}

export const throttleSyncPush = limiter.define('sync_push', async (ctx) => {
  const user = ctx.auth.getUserOrFail()
  const limits = await planRateLimits(user)
  return limiter
    .allowRequests(limits.syncPushPerMinute)
    .every(rateLimitWindow)
    .usingKey(`user:${user.id}`)
})

export const throttleSyncPull = limiter.define('sync_pull', async (ctx) => {
  const user = ctx.auth.getUserOrFail()
  const limits = await planRateLimits(user)
  return limiter
    .allowRequests(limits.syncPullPerMinute)
    .every(rateLimitWindow)
    .usingKey(`user:${user.id}`)
})

export const throttleSyncIp = limiter.define('sync_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.syncPerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

export const throttleRevisions = limiter.define('revisions', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.revisionsPerUser)
    .every(rateLimitWindow)
    .usingKey(`user:${ctx.auth.getUserOrFail().id}`)
})

export const throttleRevisionsIp = limiter.define('revisions_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.revisionsPerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

export const throttleTokenCreation = limiter.define('token_creation', async (ctx) => {
  const user = ctx.auth.getUserOrFail()
  const limits = await planRateLimits(user)
  return limiter
    .allowRequests(limits.tokenCreationsPerHour)
    .every('1 hour')
    .usingKey(`user:${user.id}`)
})

export const throttleTokensIp = limiter.define('tokens_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.tokensPerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

export const throttleAccount = limiter.define('account', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.accountPerUser)
    .every(rateLimitWindow)
    .usingKey(`user:${ctx.auth.getUserOrFail().id}`)
})

export const throttleTwoFactorIp = limiter.define('two_factor_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.twoFactorPerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

export const throttleMcpIp = limiter.define('mcp_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.mcpPerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

/** Runs after `McpAuthMiddleware`, which resolves the token's user. */
export const throttleMcp = limiter.define('mcp', async (ctx) => {
  const user = ctx.agentCaller?.user ?? ctx.auth.getUserOrFail()
  const limits = await planRateLimits(user)
  return limiter
    .allowRequests(limits.mcpPerMinute)
    .every(rateLimitWindow)
    .usingKey(`user:${user.id}`)
})

export const throttleAttachments = limiter.define('attachments', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.attachmentsPerUser)
    .every(rateLimitWindow)
    .usingKey(`user:${ctx.auth.getUserOrFail().id}`)
})

export const throttleAttachmentsIp = limiter.define('attachments_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.attachmentsPerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

export const throttleUrlTitle = limiter.define('url_title', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.urlTitlePerUser)
    .every(rateLimitWindow)
    .usingKey(`user:${ctx.auth.getUserOrFail().id}`)
})

export const throttleUrlTitleIp = limiter.define('url_title_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.urlTitlePerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

export const throttleStats = limiter.define('stats', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.statsPerUser)
    .every(rateLimitWindow)
    .usingKey(`user:${ctx.auth.getUserOrFail().id}`)
})

export const throttleStatsIp = limiter.define('stats_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.statsPerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

export const throttlePublicShareIp = limiter.define('public_share_ip', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.publicSharePerIp)
    .every(rateLimitWindow)
    .usingKey(`ip:${ctx.request.ip()}`)
})

export const throttlePublicShareAttachmentsIp = limiter.define(
  'public_share_attachments_ip',
  (ctx) => {
    return limiter
      .allowRequests(apiRateLimits.publicShareAttachmentsPerIp)
      .every(rateLimitWindow)
      .usingKey(`ip:${ctx.request.ip()}`)
  }
)

export const throttleAccountExport = limiter.define('account_export', (ctx) => {
  return limiter
    .allowRequests(apiRateLimits.accountExportsPerHour)
    .every(accountExportWindow)
    .usingKey(`user:${ctx.auth.getUserOrFail().id}`)
})
