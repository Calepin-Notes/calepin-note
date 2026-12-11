import { computed } from 'vue'
import type { TwoFactorProtectedInput, TwoFactorSetupResponse } from '@calepin/shared'
import { twoFactorApi } from '@/api/two_factor'
import { twoFactorStateFromError } from '@/helpers/two_factor'
import { useAuthStore } from '@/stores/auth'

/**
 * Two-factor authentication of the account (SPEC §8.8), for the settings.
 * Server only: nothing is kept on the device but the on/off state of the
 * profile, brought up to date after each change. The secret and the
 * recovery codes are handed to the caller and never stored.
 */
export function useTwoFactorSettings() {
  const auth = useAuthStore()
  const enabled = computed(() => auth.user?.twoFactorEnabled ?? false)

  /** A refusal telling the account's real state corrects the one shown. */
  async function tracked<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request()
    } catch (error) {
      const state = twoFactorStateFromError(error)
      if (state !== null) void auth.setTwoFactorEnabled(state)
      throw error
    }
  }

  /** Starts the enrolment: nothing is on until `confirm`. */
  function setup(password: string): Promise<TwoFactorSetupResponse> {
    return tracked(() => twoFactorApi.setup({ password }))
  }

  /** Turns it on with a first code; answers the recovery codes, given once. */
  async function confirm(code: string): Promise<string[]> {
    const { recoveryCodes } = await tracked(() => twoFactorApi.confirm({ code }))
    void auth.setTwoFactorEnabled(true)
    return recoveryCodes
  }

  /** New recovery codes, given once; the previous ones stop working. */
  async function regenerate(input: TwoFactorProtectedInput): Promise<string[]> {
    return (await tracked(() => twoFactorApi.regenerateRecoveryCodes(input))).recoveryCodes
  }

  async function disable(input: TwoFactorProtectedInput): Promise<void> {
    await tracked(() => twoFactorApi.disable(input))
    void auth.setTwoFactorEnabled(false)
  }

  return { enabled, setup, confirm, regenerate, disable }
}
