/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  auth: {
    register: typeof routes['auth.register']
    login: typeof routes['auth.login']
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
  }
  spa: typeof routes['spa']
}
