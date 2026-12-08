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
  spa: typeof routes['spa']
}
