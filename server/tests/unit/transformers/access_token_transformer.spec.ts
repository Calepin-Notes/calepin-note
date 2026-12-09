import { test } from '@japa/runner'
import { AccessToken } from '@adonisjs/auth/access_tokens'
import { Secret } from '@adonisjs/core/helpers'
import AccessTokenTransformer from '#transformers/access_token_transformer'

function token(overrides: Partial<ConstructorParameters<typeof AccessToken>[0]> = {}) {
  return new AccessToken({
    identifier: 12,
    tokenableId: '0190c0de-0000-7000-8000-00000000abcd',
    type: 'auth_token',
    hash: 'stored-hash-value',
    name: 'claude-code',
    abilities: ['read_write'],
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    updatedAt: new Date('2026-12-01T10:00:00.000Z'),
    lastUsedAt: new Date('2026-12-09T08:30:00.000Z'),
    expiresAt: null,
    secret: new Secret('cpn_secret-value'),
    prefix: 'cpn_',
    ...overrides,
  })
}

test.group('AccessTokenTransformer', () => {
  test('matches the shared AccessTokenSummary shape', ({ assert }) => {
    assert.deepEqual(new AccessTokenTransformer(token()).toObject(), {
      id: 12,
      name: 'claude-code',
      ability: 'read_write',
      created_at: '2026-12-01T10:00:00.000Z',
      last_used_at: '2026-12-09T08:30:00.000Z',
    })
  })

  test('shows a token never used, read only', ({ assert }) => {
    const output = new AccessTokenTransformer(
      token({ lastUsedAt: null, abilities: ['read'] })
    ).toObject()

    assert.isNull(output.last_used_at)
    assert.equal(output.ability, 'read')
  })

  test('never leaks the secret, the hash nor the owner', ({ assert }) => {
    const json = JSON.stringify(new AccessTokenTransformer(token()).toObject())

    assert.notInclude(json, 'cpn_secret-value')
    assert.notInclude(json, 'stored-hash-value')
    assert.notInclude(json, '0190c0de-0000-7000-8000-00000000abcd')
  })
})
