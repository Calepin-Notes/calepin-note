/* eslint-disable prettier/prettier */
import type { AdonisEndpoint } from '@tuyau/core/types'
import type { Registry } from './schema.d.ts'
import type { ApiDefinition } from './tree.d.ts'

export type { Route, Path } from './schema.d.ts'

const placeholder: any = {}

const routes = {
  'auth.register': {
    methods: ["POST"],
    pattern: '/api/auth/register',
    tokens: [[0,"api"],[0,"auth"],[0,"register"]],
    types: placeholder as Registry['auth.register']['types'],
  },
  'auth.login': {
    methods: ["POST"],
    pattern: '/api/auth/login',
    tokens: [[0,"api"],[0,"auth"],[0,"login"]],
    types: placeholder as Registry['auth.login']['types'],
  },
  'auth.twoFactor': {
    methods: ["POST"],
    pattern: '/api/auth/two-factor',
    tokens: [[0,"api"],[0,"auth"],[0,"two-factor"]],
    types: placeholder as Registry['auth.twoFactor']['types'],
  },
  'auth.twoFactor.cancel': {
    methods: ["DELETE"],
    pattern: '/api/auth/two-factor',
    tokens: [[0,"api"],[0,"auth"],[0,"two-factor"]],
    types: placeholder as Registry['auth.twoFactor.cancel']['types'],
  },
  'auth.verifyEmail': {
    methods: ["POST"],
    pattern: '/api/auth/verify-email',
    tokens: [[0,"api"],[0,"auth"],[0,"verify-email"]],
    types: placeholder as Registry['auth.verifyEmail']['types'],
  },
  'auth.forgotPassword': {
    methods: ["POST"],
    pattern: '/api/auth/forgot-password',
    tokens: [[0,"api"],[0,"auth"],[0,"forgot-password"]],
    types: placeholder as Registry['auth.forgotPassword']['types'],
  },
  'auth.resetPassword': {
    methods: ["POST"],
    pattern: '/api/auth/reset-password',
    tokens: [[0,"api"],[0,"auth"],[0,"reset-password"]],
    types: placeholder as Registry['auth.resetPassword']['types'],
  },
  'auth.me': {
    methods: ["GET","HEAD"],
    pattern: '/api/auth/me',
    tokens: [[0,"api"],[0,"auth"],[0,"me"]],
    types: placeholder as Registry['auth.me']['types'],
  },
  'auth.logout': {
    methods: ["POST"],
    pattern: '/api/auth/logout',
    tokens: [[0,"api"],[0,"auth"],[0,"logout"]],
    types: placeholder as Registry['auth.logout']['types'],
  },
  'auth.verifyEmail.resend': {
    methods: ["POST"],
    pattern: '/api/auth/verify-email/resend',
    tokens: [[0,"api"],[0,"auth"],[0,"verify-email"],[0,"resend"]],
    types: placeholder as Registry['auth.verifyEmail.resend']['types'],
  },
  'sync.push': {
    methods: ["POST"],
    pattern: '/api/sync/push',
    tokens: [[0,"api"],[0,"sync"],[0,"push"]],
    types: placeholder as Registry['sync.push']['types'],
  },
  'sync.pull': {
    methods: ["GET","HEAD"],
    pattern: '/api/sync/pull',
    tokens: [[0,"api"],[0,"sync"],[0,"pull"]],
    types: placeholder as Registry['sync.pull']['types'],
  },
  'notes.revisions.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/notes/:id/revisions',
    tokens: [[0,"api"],[0,"notes"],[1,"id"],[0,"revisions"]],
    types: placeholder as Registry['notes.revisions.index']['types'],
  },
  'notes.revisions.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/notes/:id/revisions/:revisionId',
    tokens: [[0,"api"],[0,"notes"],[1,"id"],[0,"revisions"],[1,"revisionId"]],
    types: placeholder as Registry['notes.revisions.show']['types'],
  },
  'notes.revisions.restore': {
    methods: ["POST"],
    pattern: '/api/notes/:id/revisions/:revisionId/restore',
    tokens: [[0,"api"],[0,"notes"],[1,"id"],[0,"revisions"],[1,"revisionId"],[0,"restore"]],
    types: placeholder as Registry['notes.revisions.restore']['types'],
  },
  'attachments.store': {
    methods: ["PUT"],
    pattern: '/api/attachments/:id',
    tokens: [[0,"api"],[0,"attachments"],[1,"id"]],
    types: placeholder as Registry['attachments.store']['types'],
  },
  'attachments.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/attachments/:id',
    tokens: [[0,"api"],[0,"attachments"],[1,"id"]],
    types: placeholder as Registry['attachments.show']['types'],
  },
  'attachments.destroy': {
    methods: ["DELETE"],
    pattern: '/api/attachments/:id',
    tokens: [[0,"api"],[0,"attachments"],[1,"id"]],
    types: placeholder as Registry['attachments.destroy']['types'],
  },
  'notes.share.store': {
    methods: ["POST"],
    pattern: '/api/notes/:id/share',
    tokens: [[0,"api"],[0,"notes"],[1,"id"],[0,"share"]],
    types: placeholder as Registry['notes.share.store']['types'],
  },
  'notes.share.destroy': {
    methods: ["DELETE"],
    pattern: '/api/notes/:id/share',
    tokens: [[0,"api"],[0,"notes"],[1,"id"],[0,"share"]],
    types: placeholder as Registry['notes.share.destroy']['types'],
  },
  'shared.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/shared/:slug',
    tokens: [[0,"api"],[0,"shared"],[1,"slug"]],
    types: placeholder as Registry['shared.show']['types'],
  },
  'shared.attachment': {
    methods: ["GET","HEAD"],
    pattern: '/api/shared/:slug/attachments/:id',
    tokens: [[0,"api"],[0,"shared"],[1,"slug"],[0,"attachments"],[1,"id"]],
    types: placeholder as Registry['shared.attachment']['types'],
  },
  'account.update': {
    methods: ["PATCH"],
    pattern: '/api/account',
    tokens: [[0,"api"],[0,"account"]],
    types: placeholder as Registry['account.update']['types'],
  },
  'account.email.confirm': {
    methods: ["POST"],
    pattern: '/api/account/email/confirm',
    tokens: [[0,"api"],[0,"account"],[0,"email"],[0,"confirm"]],
    types: placeholder as Registry['account.email.confirm']['types'],
  },
  'account.twoFactor.setup': {
    methods: ["POST"],
    pattern: '/api/account/two-factor/setup',
    tokens: [[0,"api"],[0,"account"],[0,"two-factor"],[0,"setup"]],
    types: placeholder as Registry['account.twoFactor.setup']['types'],
  },
  'account.twoFactor.confirm': {
    methods: ["POST"],
    pattern: '/api/account/two-factor/confirm',
    tokens: [[0,"api"],[0,"account"],[0,"two-factor"],[0,"confirm"]],
    types: placeholder as Registry['account.twoFactor.confirm']['types'],
  },
  'account.twoFactor.recoveryCodes': {
    methods: ["POST"],
    pattern: '/api/account/two-factor/recovery-codes',
    tokens: [[0,"api"],[0,"account"],[0,"two-factor"],[0,"recovery-codes"]],
    types: placeholder as Registry['account.twoFactor.recoveryCodes']['types'],
  },
  'account.twoFactor.destroy': {
    methods: ["DELETE"],
    pattern: '/api/account/two-factor',
    tokens: [[0,"api"],[0,"account"],[0,"two-factor"]],
    types: placeholder as Registry['account.twoFactor.destroy']['types'],
  },
  'account.destroy': {
    methods: ["DELETE"],
    pattern: '/api/account',
    tokens: [[0,"api"],[0,"account"]],
    types: placeholder as Registry['account.destroy']['types'],
  },
  'account.restore': {
    methods: ["POST"],
    pattern: '/api/account/restore',
    tokens: [[0,"api"],[0,"account"],[0,"restore"]],
    types: placeholder as Registry['account.restore']['types'],
  },
  'billing.checkout': {
    methods: ["POST"],
    pattern: '/api/billing/checkout',
    tokens: [[0,"api"],[0,"billing"],[0,"checkout"]],
    types: placeholder as Registry['billing.checkout']['types'],
  },
  'billing.portal': {
    methods: ["POST"],
    pattern: '/api/billing/portal',
    tokens: [[0,"api"],[0,"billing"],[0,"portal"]],
    types: placeholder as Registry['billing.portal']['types'],
  },
  'billing.webhooks': {
    methods: ["POST"],
    pattern: '/api/billing/webhooks',
    tokens: [[0,"api"],[0,"billing"],[0,"webhooks"]],
    types: placeholder as Registry['billing.webhooks']['types'],
  },
  'tokens.index': {
    methods: ["GET","HEAD"],
    pattern: '/api/tokens',
    tokens: [[0,"api"],[0,"tokens"]],
    types: placeholder as Registry['tokens.index']['types'],
  },
  'tokens.store': {
    methods: ["POST"],
    pattern: '/api/tokens',
    tokens: [[0,"api"],[0,"tokens"]],
    types: placeholder as Registry['tokens.store']['types'],
  },
  'tokens.destroy': {
    methods: ["DELETE"],
    pattern: '/api/tokens/:id',
    tokens: [[0,"api"],[0,"tokens"],[1,"id"]],
    types: placeholder as Registry['tokens.destroy']['types'],
  },
  'mcp.handle': {
    methods: ["POST"],
    pattern: '/mcp',
    tokens: [[0,"mcp"]],
    types: placeholder as Registry['mcp.handle']['types'],
  },
  'mcp.sessions': {
    methods: ["GET","DELETE"],
    pattern: '/mcp',
    tokens: [[0,"mcp"]],
    types: placeholder as Registry['mcp.sessions']['types'],
  },
  'url_title.show': {
    methods: ["POST"],
    pattern: '/api/url-title',
    tokens: [[0,"api"],[0,"url-title"]],
    types: placeholder as Registry['url_title.show']['types'],
  },
  'stats.task_checks': {
    methods: ["GET","HEAD"],
    pattern: '/api/stats/task-checks',
    tokens: [[0,"api"],[0,"stats"],[0,"task-checks"]],
    types: placeholder as Registry['stats.task_checks']['types'],
  },
  'export.show': {
    methods: ["GET","HEAD"],
    pattern: '/api/export',
    tokens: [[0,"api"],[0,"export"]],
    types: placeholder as Registry['export.show']['types'],
  },
  'realtime.events': {
    methods: ["GET","HEAD"],
    pattern: '/__transmit/events',
    tokens: [[0,"__transmit"],[0,"events"]],
    types: placeholder as Registry['realtime.events']['types'],
  },
  'realtime.subscribe': {
    methods: ["POST"],
    pattern: '/__transmit/subscribe',
    tokens: [[0,"__transmit"],[0,"subscribe"]],
    types: placeholder as Registry['realtime.subscribe']['types'],
  },
  'realtime.unsubscribe': {
    methods: ["POST"],
    pattern: '/__transmit/unsubscribe',
    tokens: [[0,"__transmit"],[0,"unsubscribe"]],
    types: placeholder as Registry['realtime.unsubscribe']['types'],
  },
  'spa': {
    methods: ["GET","HEAD"],
    pattern: '/*',
    tokens: [[2,"*"]],
    types: placeholder as Registry['spa']['types'],
  },
} as const satisfies Record<string, AdonisEndpoint>

export { routes }

export const registry = {
  routes,
  $tree: {} as ApiDefinition,
}

declare module '@tuyau/core/types' {
  export interface UserRegistry {
    routes: typeof routes
    $tree: ApiDefinition
  }
}
