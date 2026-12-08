import { inject } from '@adonisjs/core'
import limiter from '@adonisjs/limiter/services/main'
import type User from '#models/user'
import AuthService from '#services/auth_service'
import { normalizeEmail } from '#helpers/email'

/**
 * Credentials check limited per account: 5 failures block the account's
 * logins for 20 minutes, whatever the IP address.
 */
@inject()
export default class LoginService {
  constructor(private auth: AuthService) {}

  /**
   * Returns the user matching the credentials, or throws an invalid
   * credentials / too many requests error.
   */
  async attempt(email: string, password: string): Promise<User> {
    const accountLimiter = limiter.use({
      requests: 5,
      duration: '20 minutes',
      blockDuration: '20 minutes',
    })
    const [error, user] = await accountLimiter.penalize(`login:${normalizeEmail(email)}`, () =>
      this.auth.attempt(email, password)
    )
    if (error) {
      throw error
    }
    return user
  }
}
