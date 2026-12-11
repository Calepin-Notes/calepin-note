import { test } from '@japa/runner'
import type { ApiClient } from '@japa/api-client'
import app from '@adonisjs/core/services/app'
import { twoFactorChallengeMinutes } from '@calepin/shared'
import UserTokenService from '#services/user_token_service'
import { apiRateLimits } from '#start/limiter'
import { twoFactorAttempts } from '#constants/two_factor'
import { setupHttpGroup } from '#tests/utils/http'
import { lastMailedToken } from '#tests/utils/mails'
import {
  DEFAULT_TEST_PASSWORD,
  DEFAULT_TEST_RECOVERY_CODES,
  UserFactory,
} from '#database/factories/user_factory'
import {
  OTHER_TEST_TOTP_SECRET,
  storedLastStep,
  storedRecoveryCodes,
  storedTwoFactor,
  TEST_EPOCH,
  totpCodeAt,
  useFakeClock,
  useTotpSecret,
  wrongTotpCodeAt,
} from '#tests/utils/two_factor'

const [recoveryCode] = DEFAULT_TEST_RECOVERY_CODES

test.group('Two-factor sign-in: password step', (group) => {
  setupHttpGroup(group)
  useFakeClock(group)

  test('an account without two-factor signs in with its password alone, as before', async ({
    client,
  }) => {
    const user = await UserFactory.create()

    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })

    login.assertStatus(200)
    login.assertBodyContains({ data: { id: user.id, twoFactorEnabled: false } })
    const me = await client.get('/api/auth/me').withSession(login.session())
    me.assertStatus(200)
  })

  test('an account with two-factor gets 202 and no session', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })

    login.assertStatus(202)
    login.assertBody({ twoFactorRequired: true })
    const me = await client.get('/api/auth/me').withSession(login.session())
    me.assertStatus(401)
  })

  test('no protected route opens between the two steps', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })

    const account = await client
      .patch('/api/account')
      .withSession(login.session())
      .json({ timeZone: 'Europe/Paris' })
    const tokens = await client.get('/api/tokens').withSession(login.session())

    account.assertStatus(401)
    tokens.assertStatus(401)
  })

  test('a wrong password answers as it does without two-factor', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: 'wrong-password' })

    login.assertStatus(400)
    login.assertBodyContains({ code: 'E_INVALID_CREDENTIALS' })
    const second = await client
      .post('/api/auth/two-factor')
      .withSession(login.session())
      .json({ code: await totpCodeAt(TEST_EPOCH) })
    second.assertStatus(401)
    second.assertBodyContains({ code: 'E_TWO_FACTOR_CHALLENGE_EXPIRED' })
  })

  test('the password step is still limited per account', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    for (let attempt = 0; attempt < 5; attempt++) {
      await client.post('/api/auth/login').json({ email: user.email, password: 'wrong-password' })
    }

    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })

    login.assertStatus(429)
  })
})

test.group('Two-factor sign-in: code step', (group) => {
  setupHttpGroup(group)
  const clock = useFakeClock(group)

  /** The password step of a two-factor account; its session carries the pending sign-in. */
  async function passwordStep(
    client: ApiClient,
    email: string,
    password: string = DEFAULT_TEST_PASSWORD
  ) {
    const login = await client.post('/api/auth/login').json({ email, password })
    login.assertStatus(202)
    return login.session()
  }

  test('signs in with the TOTP code and answers the user, as a login does', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)

    const response = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(200)
    response.assertBodyContains({
      data: { id: user.id, email: user.email, twoFactorEnabled: true },
    })
    assert.isUndefined(response.session('two_factor.sign_in'))
    const me = await client.get('/api/auth/me').withSession(response.session())
    me.assertStatus(200)
    me.assertBodyContains({ data: { id: user.id } })
  })

  test('accepts a code typed with spaces', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)
    const code = await totpCodeAt(TEST_EPOCH)

    const response = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ code: ` ${code.slice(0, 3)} ${code.slice(3)} ` })

    response.assertStatus(200)
  })

  test('accepts a code one step away from the server clock', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)
    const code = await totpCodeAt(TEST_EPOCH)
    clock.advanceSteps(1)

    const response = await client.post('/api/auth/two-factor').withSession(pending).json({ code })

    response.assertStatus(200)
  })

  test('refuses a wrong code and opens no session; the right one still works after', async ({
    client,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)

    const refused = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ code: await wrongTotpCodeAt(TEST_EPOCH) })

    refused.assertStatus(401)
    refused.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
    const me = await client.get('/api/auth/me').withSession(refused.session())
    me.assertStatus(401)
    const accepted = await client
      .post('/api/auth/two-factor')
      .withSession(refused.session())
      .json({ code: await totpCodeAt(TEST_EPOCH) })
    accepted.assertStatus(200)
  })

  test('refuses a TOTP code that already signed in once (replay)', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const code = await totpCodeAt(TEST_EPOCH)
    const first = await client
      .post('/api/auth/two-factor')
      .withSession(await passwordStep(client, user.email))
      .json({ code })
    first.assertStatus(200)

    const replay = await client
      .post('/api/auth/two-factor')
      .withSession(await passwordStep(client, user.email))
      .json({ code })

    replay.assertStatus(401)
    replay.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
  })

  test('signs in with a recovery code, typed loosely, and consumes it', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)

    const response = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ recoveryCode: ` ${recoveryCode.toLowerCase().replace('-', ' ')} ` })

    response.assertStatus(200)
    response.assertBodyContains({ data: { id: user.id } })
    const stored = await storedTwoFactor(user.id)
    assert.lengthOf(stored.recoveryCodes!, DEFAULT_TEST_RECOVERY_CODES.length - 1)
  })

  test('refuses a recovery code that was already used', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const first = await client
      .post('/api/auth/two-factor')
      .withSession(await passwordStep(client, user.email))
      .json({ recoveryCode })
    first.assertStatus(200)

    const reuse = await client
      .post('/api/auth/two-factor')
      .withSession(await passwordStep(client, user.email))
      .json({ recoveryCode })

    reuse.assertStatus(401)
    reuse.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
  })

  test("refuses another account's TOTP code and recovery code", async ({ client, assert }) => {
    const alice = await UserFactory.apply('withTwoFactor').create()
    const bob = await UserFactory.apply('withTwoFactor').create()
    await useTotpSecret(alice, OTHER_TEST_TOTP_SECRET)
    const pending = await passwordStep(client, alice.email)

    const withCode = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ code: await totpCodeAt(TEST_EPOCH) })

    withCode.assertStatus(401)
    withCode.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
    assert.isNull(await storedLastStep(bob.id))
  })

  test('a right code without a pending sign-in is refused as an expired challenge', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client
      .post('/api/auth/two-factor')
      .json({ code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(401)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_CHALLENGE_EXPIRED' })
    assert.isNull(await storedLastStep(user.id))
  })

  test('the challenge lasts its minutes, to the second', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)
    clock.advance(twoFactorChallengeMinutes * 60)

    const response = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ code: await totpCodeAt(clock.now()) })

    response.assertStatus(200)
  })

  test('refuses a right code once the challenge expired, and spends nothing', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)
    clock.advance(twoFactorChallengeMinutes * 60 + 1)

    const withCode = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ code: await totpCodeAt(clock.now()) })
    const withRecoveryCode = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ recoveryCode })

    withCode.assertStatus(401)
    withCode.assertBodyContains({ code: 'E_TWO_FACTOR_CHALLENGE_EXPIRED' })
    withRecoveryCode.assertStatus(401)
    withRecoveryCode.assertBodyContains({ code: 'E_TWO_FACTOR_CHALLENGE_EXPIRED' })
    const stored = await storedTwoFactor(user.id)
    assert.isNull(stored.totpLastStep)
    assert.lengthOf(stored.recoveryCodes!, DEFAULT_TEST_RECOVERY_CODES.length)
  })

  test('a challenge is spent by the sign-in it opened', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)
    const first = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ code: await totpCodeAt(TEST_EPOCH) })
    await client.post('/api/auth/logout').withSession(first.session())
    clock.advanceSteps(1)

    const second = await client
      .post('/api/auth/two-factor')
      .json({ code: await totpCodeAt(clock.now()) })

    second.assertStatus(401)
    second.assertBodyContains({ code: 'E_TWO_FACTOR_CHALLENGE_EXPIRED' })
  })

  test('refuses a body without a code, with both codes, or with a malformed one', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)
    const code = await totpCodeAt(TEST_EPOCH)
    const bodies = [
      {},
      { code, recoveryCode },
      { code: '12345' },
      { code: 'abcdef' },
      { code: 123456 },
      { recoveryCode: 'K7QMX-4TPR' },
      { recoveryCode: 'K7QMX-4TPR0' },
    ]

    for (const body of bodies) {
      const response = await client
        .post('/api/auth/two-factor')
        .withSession(pending)
        .json(body as never)
      response.assertStatus(422)
    }
    const stored = await storedTwoFactor(user.id)
    assert.isNull(stored.totpLastStep)
    assert.lengthOf(stored.recoveryCodes!, DEFAULT_TEST_RECOVERY_CODES.length)
  })

  test('refuses a session that is already signed in', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client
      .post('/api/auth/two-factor')
      .loginAs(user)
      .json({ code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(409)
  })

  test('giving the sign-in up forgets it: the right code is then refused', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)

    const cancelled = await client.delete('/api/auth/two-factor').withSession(pending)
    const response = await client
      .post('/api/auth/two-factor')
      .withSession(cancelled.session())
      .json({ code: await totpCodeAt(TEST_EPOCH) })

    cancelled.assertStatus(204)
    response.assertStatus(401)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_CHALLENGE_EXPIRED' })
    assert.isNull(await storedLastStep(user.id))
  })

  test('giving up without a pending sign-in answers the same', async ({ client }) => {
    const response = await client.delete('/api/auth/two-factor')

    response.assertStatus(204)
  })

  test('giving up is refused to a session that is already signed in', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client.delete('/api/auth/two-factor').loginAs(user)

    response.assertStatus(409)
  })

  test('blocks an address on the account after its wrong codes, even for the right one', async ({
    client,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const pending = await passwordStep(client, user.email)
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    for (let attempt = 0; attempt < twoFactorAttempts.signInPerAccountAndIp; attempt++) {
      await client.post('/api/auth/two-factor').withSession(pending).json({ code: wrong })
    }

    const response = await client
      .post('/api/auth/two-factor')
      .withSession(pending)
      .json({ code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(429)
    response.assertBodyContains({ code: 'E_TOO_MANY_REQUESTS' })
  })

  test('limits the code attempts of one address, whatever the account', async ({ client }) => {
    for (let attempt = 0; attempt < apiRateLimits.twoFactorPerIp; attempt++) {
      await client.post('/api/auth/two-factor').json({ code: '000000' })
    }

    const response = await client.post('/api/auth/two-factor').json({ code: '000000' })

    response.assertStatus(429)
  })
})

test.group('Two-factor: every way into a session', (group) => {
  setupHttpGroup(group)
  useFakeClock(group)

  test('after a password reset, the login still asks for the code', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    await client.post('/api/auth/forgot-password').json({ email: user.email })

    const reset = await client
      .post('/api/auth/reset-password')
      .json({ token: lastMailedToken('reset'), password: 'brand-new-password' })

    reset.assertStatus(204)
    const afterReset = await client.get('/api/auth/me').withSession(reset.session())
    afterReset.assertStatus(401)
    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: 'brand-new-password' })
    login.assertStatus(202)
    login.assertBody({ twoFactorRequired: true })
    const me = await client.get('/api/auth/me').withSession(login.session())
    me.assertStatus(401)
    const second = await client
      .post('/api/auth/two-factor')
      .withSession(login.session())
      .json({ code: await totpCodeAt(TEST_EPOCH) })
    second.assertStatus(200)
  })

  test('a password reset leaves two-factor on', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)
    await client.post('/api/auth/forgot-password').json({ email: user.email })

    await client
      .post('/api/auth/reset-password')
      .json({ token: lastMailedToken('reset'), password: 'brand-new-password' })

    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test('verifying the e-mail of a two-factor account opens no session', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').apply('unverified').create()
    const tokens = await app.container.make(UserTokenService)
    const token = await tokens.issue(user, 'email_verification')

    const response = await client.post('/api/auth/verify-email').json({ token })

    response.assertStatus(200)
    const me = await client.get('/api/auth/me').withSession(response.session())
    me.assertStatus(401)
  })

  test('registration opens the session of the new account, which has no two-factor', async ({
    client,
  }) => {
    const response = await client
      .post('/api/auth/register')
      .json({ email: 'new@example.test', password: 'a-long-password' })

    response.assertStatus(201)
    response.assertBodyContains({ data: { twoFactorEnabled: false } })
    const me = await client.get('/api/auth/me').withSession(response.session())
    me.assertStatus(200)
  })

  test('registering the address of a two-factor account opens no session', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client
      .post('/api/auth/register')
      .json({ email: user.email, password: 'a-long-password' })

    response.assertStatus(409)
    const me = await client.get('/api/auth/me').withSession(response.session())
    me.assertStatus(401)
  })
})

test.group('Two-factor sign-in: parallel requests', (group) => {
  setupHttpGroup(group)
  useFakeClock(group)

  test('the same TOTP code sent several times at once signs in once', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })
    const code = await totpCodeAt(TEST_EPOCH)

    const responses = await Promise.all(
      Array.from({ length: 4 }, () =>
        client.post('/api/auth/two-factor').withSession(login.session()).json({ code })
      )
    )

    const statuses = responses.map((response) => response.status()).sort()
    assert.deepEqual(statuses, [200, 401, 401, 401])
  })

  test('the same recovery code sent several times at once signs in once', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })

    const responses = await Promise.all(
      Array.from({ length: 4 }, () =>
        client.post('/api/auth/two-factor').withSession(login.session()).json({ recoveryCode })
      )
    )

    const statuses = responses.map((response) => response.status()).sort()
    assert.deepEqual(statuses, [200, 401, 401, 401])
    assert.lengthOf(await storedRecoveryCodes(user.id), DEFAULT_TEST_RECOVERY_CODES.length - 1)
  })

  test('wrong codes sent at once cannot outrun the limit of the account', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const login = await client
      .post('/api/auth/login')
      .json({ email: user.email, password: DEFAULT_TEST_PASSWORD })
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    const sent = twoFactorAttempts.signInPerAccountAndIp + 3

    const responses = await Promise.all(
      Array.from({ length: sent }, () =>
        client.post('/api/auth/two-factor').withSession(login.session()).json({ code: wrong })
      )
    )

    const checked = responses.filter((response) => response.status() === 401)
    const blocked = responses.filter((response) => response.status() === 429)
    assert.lengthOf(checked, twoFactorAttempts.signInPerAccountAndIp)
    assert.lengthOf(blocked, sent - twoFactorAttempts.signInPerAccountAndIp)
  })
})
