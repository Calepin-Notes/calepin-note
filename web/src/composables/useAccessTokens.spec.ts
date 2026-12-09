import { afterEach, expect, test, vi } from 'vitest'
import type { AccessTokenSummary } from '@calepin/shared'
import { tokensApi } from '@/api/tokens'
import { ApiError } from '@/api/errors'
import { useAccessTokens } from './useAccessTokens'

const token = (id: number, name = `t${id}`): AccessTokenSummary => ({
  id,
  name,
  ability: 'read',
  created_at: '2026-12-09T00:00:00.000Z',
  last_used_at: null,
})

afterEach(() => vi.restoreAllMocks())

test('loads the tokens', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([token(1)])
  const tokens = useAccessTokens()

  await tokens.load()

  expect(tokens.state.value).toBe('ready')
  expect(tokens.tokens.value).toEqual([token(1)])
})

test('reports a failed load', async () => {
  vi.spyOn(tokensApi, 'list').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const tokens = useAccessTokens()

  await tokens.load()

  expect(tokens.state.value).toBe('error')
})

test('lists a new token first and returns its secret', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([token(1)])
  vi.spyOn(tokensApi, 'create').mockResolvedValue({ token: token(2), secret: 'cpn_s' })
  const tokens = useAccessTokens()
  await tokens.load()

  const created = await tokens.create({ name: 't2', ability: 'read' })

  expect(created.secret).toBe('cpn_s')
  expect(tokens.tokens.value.map((item) => item.id)).toEqual([2, 1])
})

test('drops a revoked token, even one already gone', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([token(1), token(2)])
  vi.spyOn(tokensApi, 'revoke')
    .mockResolvedValueOnce()
    .mockRejectedValueOnce(new ApiError(404, 'E_TOKEN_NOT_FOUND'))
  const tokens = useAccessTokens()
  await tokens.load()

  await tokens.revoke(1)
  await tokens.revoke(2)

  expect(tokens.tokens.value).toEqual([])
})

test('keeps a token whose revocation failed', async () => {
  vi.spyOn(tokensApi, 'list').mockResolvedValue([token(1)])
  vi.spyOn(tokensApi, 'revoke').mockRejectedValue(new ApiError(0, 'E_NETWORK'))
  const tokens = useAccessTokens()
  await tokens.load()

  await expect(tokens.revoke(1)).rejects.toThrow()

  expect(tokens.tokens.value).toHaveLength(1)
})
