import type {
  AuthUser,
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from '@calepin/shared'
import { apiRequest } from '@/api/client'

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
  async login(input: LoginInput): Promise<AuthUser> {
    return (await apiRequest<Wrapped<AuthUser>>('POST', '/api/auth/login', input)).data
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
