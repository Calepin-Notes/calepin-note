import {
  syncClientHeader,
  type AuthUser,
  type ConfirmEmailChangeInput,
  type UpdateAccountInput,
} from '@calepin/shared'
import { apiRequest } from '@/api/client'
import { syncClientId } from '@/api/sync'

export const accountApi = {
  /**
   * Updates the account (preferences, e-mail address, password); answers the
   * profile. Names this tab, which ignores the signal its change sends.
   */
  async update(input: UpdateAccountInput): Promise<AuthUser> {
    const headers = { [syncClientHeader]: syncClientId }
    return (await apiRequest<{ data: AuthUser }>('PATCH', '/api/account', input, headers)).data
  },

  /** Opens the link of an e-mail change, sent to the new address. */
  async confirmEmailChange(input: ConfirmEmailChangeInput): Promise<void> {
    await apiRequest<null>('POST', '/api/account/email/confirm', input)
  },
}
