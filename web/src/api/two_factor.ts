import type {
  RecoveryCodesResponse,
  TwoFactorConfirmInput,
  TwoFactorProtectedInput,
  TwoFactorSetupInput,
  TwoFactorSetupResponse,
} from '@calepin/shared'
import { apiRequest } from '@/api/client'

/**
 * Two-factor authentication of the signed-in account (SPEC §8.8). The
 * secret and the recovery codes are only in these answers: nothing here
 * keeps them.
 */
export const twoFactorApi = {
  /** Starts the enrolment: the secret to scan or type. Nothing is on until `confirm`. */
  setup(input: TwoFactorSetupInput): Promise<TwoFactorSetupResponse> {
    return apiRequest('POST', '/api/account/two-factor/setup', input)
  },
  /** Turns it on with a first code of the app; answers the recovery codes, once. */
  confirm(input: TwoFactorConfirmInput): Promise<RecoveryCodesResponse> {
    return apiRequest('POST', '/api/account/two-factor/confirm', input)
  },
  /** New recovery codes: the previous ones stop working. */
  regenerateRecoveryCodes(input: TwoFactorProtectedInput): Promise<RecoveryCodesResponse> {
    return apiRequest('POST', '/api/account/two-factor/recovery-codes', input)
  },
  /** Turns it off. */
  disable(input: TwoFactorProtectedInput): Promise<null> {
    return apiRequest('DELETE', '/api/account/two-factor', input)
  },
}
