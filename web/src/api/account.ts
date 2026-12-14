import type { AuthUser, ConfirmEmailChangeInput, UpdateAccountInput } from '@calepin/shared'
import { apiRequest } from '@/api/client'

export const accountApi = {
  /** Updates the account (preferences, e-mail address, password); answers the profile. */
  async update(input: UpdateAccountInput): Promise<AuthUser> {
    return (await apiRequest<{ data: AuthUser }>('PATCH', '/api/account', input)).data
  },

  /** Opens the link of an e-mail change, sent to the new address. */
  async confirmEmailChange(input: ConfirmEmailChangeInput): Promise<void> {
    await apiRequest<null>('POST', '/api/account/email/confirm', input)
  },
}
