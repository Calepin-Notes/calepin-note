import router from '@adonisjs/core/services/router'
import { middleware } from '#start/kernel'
import {
  throttleAuth,
  throttleEmails,
  throttleRegistration,
  throttleTwoFactorIp,
} from '#start/limiter'

import { controllers } from '#generated/controllers'

router
  .group(() => {
    router
      .post('register', [controllers.Registration, 'store'])
      .as('register')
      .use([middleware.guest(), throttleRegistration])
    router
      .post('login', [controllers.Session, 'store'])
      .as('login')
      .use([middleware.guest(), throttleAuth])
    router
      .post('two-factor', [controllers.TwoFactorChallenge, 'store'])
      .as('twoFactor')
      .use([middleware.guest(), throttleTwoFactorIp])
    router
      .delete('two-factor', [controllers.TwoFactorChallenge, 'destroy'])
      .as('twoFactor.cancel')
      .use([middleware.guest(), throttleTwoFactorIp])
    router
      .post('verify-email', [controllers.EmailVerification, 'store'])
      .as('verifyEmail')
      .use(throttleAuth)
    router
      .post('forgot-password', [controllers.PasswordReset, 'forgot'])
      .as('forgotPassword')
      .use(throttleEmails)
    router
      .post('reset-password', [controllers.PasswordReset, 'reset'])
      .as('resetPassword')
      .use(throttleAuth)

    router
      .group(() => {
        router.get('me', [controllers.Session, 'show']).as('me')
        router.post('logout', [controllers.Session, 'destroy']).as('logout')
        router
          .post('verify-email/resend', [controllers.EmailVerification, 'resend'])
          .as('verifyEmail.resend')
          .use(throttleEmails)
      })
      .use(middleware.auth())
  })
  .prefix('/api/auth')
  .as('auth')
