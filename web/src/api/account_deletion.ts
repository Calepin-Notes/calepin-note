import type { AccountDeletionResponse, AuthUser, DeleteAccountInput } from '@calepin/shared'
import { apiRequest } from '@/api/client'

/**
 * Account deletion (SPEC §9). Deleting signs out every device; the account
 * is purged after the grace period unless a sign-in cancels it.
 */
export const accountDeletionApi = {
  /** Deletes the signed-in account (password, plus a code with two-factor on). */
  delete(input: DeleteAccountInput): Promise<AccountDeletionResponse> {
    return apiRequest('DELETE', '/api/account', input)
  },
  /**
   * Cancels the deletion right after a sign-in refused with
   * `E_ACCOUNT_PENDING_DELETION` (the proof is in the session cookie), and
   * signs in.
   */
  async restore(): Promise<AuthUser> {
    return (await apiRequest<{ data: AuthUser }>('POST', '/api/account/restore')).data
  },
}
