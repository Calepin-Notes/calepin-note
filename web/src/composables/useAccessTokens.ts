import { ref } from 'vue'
import type { AccessTokenSummary, CreateAccessTokenInput, CreatedAccessTokenResponse } from '@calepin/shared'
import { tokensApi } from '@/api/tokens'
import { ApiError } from '@/api/errors'

export type TokensState = 'loading' | 'ready' | 'error'

/**
 * MCP tokens of the settings (SPEC §9). They live on the server only (no
 * local copy): the list needs the network, its failure is shown with a
 * retry.
 */
export function useAccessTokens() {
  const tokens = ref<AccessTokenSummary[]>([])
  const state = ref<TokensState>('loading')

  async function load(): Promise<void> {
    state.value = 'loading'
    try {
      tokens.value = await tokensApi.list()
      state.value = 'ready'
    } catch {
      state.value = 'error'
    }
  }

  /** Creates a token, listed first; the secret is only in the answer. */
  async function create(input: CreateAccessTokenInput): Promise<CreatedAccessTokenResponse> {
    const created = await tokensApi.create(input)
    tokens.value = [created.token, ...tokens.value]
    return created
  }

  /** Revokes a token; one already gone is dropped from the list too. */
  async function revoke(id: number): Promise<void> {
    try {
      await tokensApi.revoke(id)
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw error
    }
    tokens.value = tokens.value.filter((token) => token.id !== id)
  }

  return { tokens, state, load, create, revoke }
}
