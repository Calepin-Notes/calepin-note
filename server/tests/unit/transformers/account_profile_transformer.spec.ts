import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import AccountProfileTransformer from '#transformers/account_profile_transformer'
import { UserFactory } from '#database/factories/user_factory'

const createdAt = DateTime.fromISO('2026-03-04T05:06:07.089Z', { zone: 'utc' })

test.group('AccountProfileTransformer', () => {
  test('matches the shared AccountExportProfile shape', async ({ assert }) => {
    const user = await UserFactory.merge({
      email: 'alice@example.test',
      locale: 'fr',
      timeZone: 'Europe/Paris',
      theme: 'nord',
      plan: 'free',
      createdAt,
      emailVerifiedAt: createdAt.plus({ minutes: 5 }),
      onboardingCompletedAt: null,
      lastSeenVersion: '0.4.0',
      mcpEnabled: false,
      assistantSettings: { provider: 'groq', models: { groq: 'llama' } },
    }).make()

    assert.deepEqual(new AccountProfileTransformer(user).toObject(), {
      id: user.id,
      email: 'alice@example.test',
      email_verified_at: '2026-03-04T05:11:07.089Z',
      locale: 'fr',
      time_zone: 'Europe/Paris',
      theme: 'nord',
      plan: 'free',
      two_factor_enabled: false,
      onboarding_completed_at: null,
      last_seen_version: '0.4.0',
      mcp_enabled: false,
      assistant_settings: { provider: 'groq', models: { groq: 'llama' } },
      created_at: '2026-03-04T05:06:07.089Z',
    })
  })

  test('gives null for a theme never chosen and an unverified address', async ({ assert }) => {
    const user = await UserFactory.apply('unverified').merge({ createdAt }).make()

    const output = new AccountProfileTransformer(user).toObject()

    assert.isNull(output.theme)
    assert.isNull(output.email_verified_at)
    assert.isNull(output.last_seen_version)
    assert.isNull(output.assistant_settings)
  })

  test('never exposes the password, the two-factor secret nor the recovery codes', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').merge({ createdAt }).make()
    user.totpLastStep = 123

    const output = new AccountProfileTransformer(user).toObject()
    const json = JSON.stringify(output)

    assert.isTrue(output.two_factor_enabled)
    for (const field of [
      'password',
      'totp_secret',
      'totpSecret',
      'recovery_codes',
      'recoveryCodes',
      'totp_last_step',
      'totpLastStep',
    ]) {
      assert.notProperty(output, field)
    }
    assert.notInclude(json, user.password)
    assert.notInclude(json, user.totpSecret!)
    user.recoveryCodes!.forEach((code) => assert.notInclude(json, code))
  })
})
