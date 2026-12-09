import type User from '#models/user'
import type { UpdateAccountInput } from '@calepin/shared'

/**
 * The signed-in user's own account. Phase 7 only records the time zone;
 * the rest of the account settings comes in phase 13.
 */
export default class AccountService {
  /**
   * Records the user's IANA time zone (already validated), used to render
   * template dates on the MCP server.
   */
  async update(user: User, input: UpdateAccountInput): Promise<User> {
    user.timeZone = input.timeZone
    await user.save()
    return user
  }
}
