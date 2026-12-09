import type { AuthUser, UpdateAccountInput } from '@calepin/shared'
import { apiRequest } from '@/api/client'

export const accountApi = {
  /** Updates the account (phase 7: the time zone); answers the profile. */
  async update(input: UpdateAccountInput): Promise<AuthUser> {
    return (await apiRequest<{ data: AuthUser }>('PATCH', '/api/account', input)).data
  },
}
