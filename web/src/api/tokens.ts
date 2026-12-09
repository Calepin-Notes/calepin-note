import type {
  AccessTokenSummary,
  AccessTokensResponse,
  CreateAccessTokenInput,
  CreatedAccessTokenResponse,
} from '@calepin/shared'
import { apiRequest } from '@/api/client'

/**
 * MCP tokens of the signed-in user (SPEC §9), managed from the settings.
 * Online only: tokens are not part of the local data.
 */
export const tokensApi = {
  async list(): Promise<AccessTokenSummary[]> {
    return (await apiRequest<AccessTokensResponse>('GET', '/api/tokens')).tokens
  },

  /** Creates a token; its secret is in the answer only. */
  create(input: CreateAccessTokenInput): Promise<CreatedAccessTokenResponse> {
    return apiRequest<CreatedAccessTokenResponse>('POST', '/api/tokens', input)
  },

  async revoke(id: number): Promise<void> {
    await apiRequest<null>('DELETE', `/api/tokens/${encodeURIComponent(String(id))}`)
  },
}
