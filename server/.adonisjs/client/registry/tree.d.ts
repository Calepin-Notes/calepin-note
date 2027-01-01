/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  auth: {
    register: typeof routes['auth.register']
    login: typeof routes['auth.login']
    twoFactor: typeof routes['auth.twoFactor'] & {
      cancel: typeof routes['auth.twoFactor.cancel']
    }
    verifyEmail: typeof routes['auth.verifyEmail'] & {
      resend: typeof routes['auth.verifyEmail.resend']
    }
    forgotPassword: typeof routes['auth.forgotPassword']
    resetPassword: typeof routes['auth.resetPassword']
    me: typeof routes['auth.me']
    logout: typeof routes['auth.logout']
  }
  sync: {
    push: typeof routes['sync.push']
    pull: typeof routes['sync.pull']
  }
  notes: {
    revisions: {
      index: typeof routes['notes.revisions.index']
      show: typeof routes['notes.revisions.show']
      restore: typeof routes['notes.revisions.restore']
    }
    share: {
      store: typeof routes['notes.share.store']
      destroy: typeof routes['notes.share.destroy']
    }
  }
  attachments: {
    store: typeof routes['attachments.store']
    show: typeof routes['attachments.show']
    destroy: typeof routes['attachments.destroy']
  }
  shared: {
    show: typeof routes['shared.show']
    attachment: typeof routes['shared.attachment']
  }
  account: {
    update: typeof routes['account.update']
    email: {
      confirm: typeof routes['account.email.confirm']
    }
    twoFactor: {
      setup: typeof routes['account.twoFactor.setup']
      confirm: typeof routes['account.twoFactor.confirm']
      recoveryCodes: typeof routes['account.twoFactor.recoveryCodes']
      destroy: typeof routes['account.twoFactor.destroy']
    }
    destroy: typeof routes['account.destroy']
    restore: typeof routes['account.restore']
  }
  billing: {
    checkout: typeof routes['billing.checkout']
    portal: typeof routes['billing.portal']
    webhooks: typeof routes['billing.webhooks']
  }
  tokens: {
    index: typeof routes['tokens.index']
    store: typeof routes['tokens.store']
    destroy: typeof routes['tokens.destroy']
  }
  mcp: {
    handle: typeof routes['mcp.handle']
    sessions: typeof routes['mcp.sessions']
  }
  urlTitle: {
    show: typeof routes['url_title.show']
  }
  stats: {
    taskChecks: typeof routes['stats.task_checks']
  }
  export: {
    show: typeof routes['export.show']
  }
  realtime: {
    events: typeof routes['realtime.events']
    subscribe: typeof routes['realtime.subscribe']
    unsubscribe: typeof routes['realtime.unsubscribe']
  }
  spa: typeof routes['spa']
}
