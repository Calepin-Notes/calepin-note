import type {
  AuthUser,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  TwoFactorChallengeResponse,
  TwoFactorCodeInput,
  VerifyEmailInput,
} from '@calepin/shared'
import { apiRequest } from '@/api/client'
import { isTwoFactorChallenge } from '@/helpers/two_factor'

interface Wrapped<T> {
  data: T
}

export const authApi = {
  async me(): Promise<AuthUser> {
    return (await apiRequest<Wrapped<AuthUser>>('GET', '/api/auth/me')).data
  },
  async register(input: RegisterInput): Promise<AuthUser> {
    return (await apiRequest<Wrapped<AuthUser>>('POST', '/api/auth/register', input)).data
  },
  /**
   * The user, or (HTTP 202) the request for the second step when the account
   * has two-factor authentication: no session is open yet.
   */
  async login(input: LoginInput): Promise<AuthUser | TwoFactorChallengeResponse> {
    const answer = await apiRequest<Wrapped<AuthUser> | TwoFactorChallengeResponse>(
      'POST',
      '/api/auth/login',
      input
    )
    return isTwoFactorChallenge(answer) ? answer : answer.data
  },
  /** Second step of the sign-in: a code of the authenticator app, or a recovery code. */
  async verifyTwoFactor(input: TwoFactorCodeInput): Promise<AuthUser> {
    return (await apiRequest<Wrapped<AuthUser>>('POST', '/api/auth/two-factor', input)).data
  },
  /** Forgets the sign-in waiting for its second step (« Back »); nothing pending is fine too. */
  cancelTwoFactor(): Promise<null> {
    return apiRequest('DELETE', '/api/auth/two-factor')
  },
  logout(): Promise<null> {
    return apiRequest('POST', '/api/auth/logout')
  },
  async verifyEmail(input: VerifyEmailInput): Promise<AuthUser> {
    return (await apiRequest<Wrapped<AuthUser>>('POST', '/api/auth/verify-email', input)).data
  },
  resendVerification(): Promise<null> {
    return apiRequest('POST', '/api/auth/verify-email/resend')
  },
  forgotPassword(input: ForgotPasswordInput): Promise<null> {
    return apiRequest('POST', '/api/auth/forgot-password', input)
  },
  resetPassword(input: ResetPasswordInput): Promise<null> {
    return apiRequest('POST', '/api/auth/reset-password', input)
  },
}
