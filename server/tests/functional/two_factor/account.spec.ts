import { test } from '@japa/runner'
import { isRecoveryCode, recoveryCodeCount } from '@calepin/shared'
import { brand } from '@calepin/shared/brand'
import { twoFactorAttempts, twoFactorSetupMinutes } from '#constants/two_factor'
import { setupHttpGroup } from '#tests/utils/http'
import {
  DEFAULT_TEST_PASSWORD,
  DEFAULT_TEST_RECOVERY_CODES,
  UserFactory,
} from '#database/factories/user_factory'
import {
  OTHER_TEST_TOTP_SECRET,
  storedTotpSecret,
  storedTwoFactor,
  TEST_EPOCH,
  totpCodeAt,
  useFakeClock,
  useTotpSecret,
  wrongTotpCodeAt,
} from '#tests/utils/two_factor'

const password = DEFAULT_TEST_PASSWORD
const [recoveryCode] = DEFAULT_TEST_RECOVERY_CODES
const off = { totpSecret: null, recoveryCodes: null, totpLastStep: null }

test.group('Two-factor account routes: access', (group) => {
  setupHttpGroup(group)
  useFakeClock(group)

  test('every route needs a session', async ({ client }) => {
    const code = await totpCodeAt(TEST_EPOCH)
    const responses = [
      await client.post('/api/account/two-factor/setup').json({ password }),
      await client.post('/api/account/two-factor/confirm').json({ code }),
      await client.post('/api/account/two-factor/recovery-codes').json({ password, code }),
      await client.delete('/api/account/two-factor').json({ password, code }),
    ]

    for (const response of responses) {
      response.assertStatus(401)
    }
  })

  test('a sign-in waiting for its code reaches none of them', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const login = await client.post('/api/auth/login').json({ email: user.email, password })
    const code = await totpCodeAt(TEST_EPOCH)

    const response = await client
      .delete('/api/account/two-factor')
      .withSession(login.session())
      .json({ password, code })

    response.assertStatus(401)
    assert.isNotNull(await storedTotpSecret(user.id))
  })
})

test.group('POST /api/account/two-factor/setup', (group) => {
  setupHttpGroup(group)
  useFakeClock(group)

  test('answers a secret and its otpauth URI, and turns nothing on yet', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.merge({ email: 'alice@example.test' }).create()

    const response = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })

    response.assertStatus(200)
    const { secret, otpauthUrl } = response.body()
    const url = new URL(otpauthUrl)
    assert.sameMembers(Object.keys(response.body()), ['secret', 'otpauthUrl'])
    assert.match(secret, /^[A-Z2-7]{32}$/)
    assert.equal(url.searchParams.get('secret'), secret)
    assert.equal(url.searchParams.get('issuer'), brand.name)
    assert.equal(decodeURIComponent(url.pathname), `/${brand.name}:alice@example.test`)
    assert.deepEqual(await storedTwoFactor(user.id), off)
    const me = await client.get('/api/auth/me').loginAs(user)
    me.assertBodyContains({ data: { twoFactorEnabled: false } })
  })

  test('keeps the pending secret out of reach in the session', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })

    assert.notInclude(JSON.stringify(response.session()), response.body().secret)
  })

  test('refuses a missing password', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({} as never)

    response.assertStatus(422)
    assert.isUndefined(response.session('two_factor.setup'))
  })

  test('refuses a wrong password with the invalid-credentials error', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password: 'wrong-password' })

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_INVALID_CREDENTIALS' })
    assert.isUndefined(response.session('two_factor.setup'))
  })

  test('refuses an account where it is already on', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)

    const response = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_ALREADY_ENABLED' })
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })
})

test.group('POST /api/account/two-factor/confirm', (group) => {
  setupHttpGroup(group)
  const clock = useFakeClock(group)

  test('turns it on with a code of the pending secret and answers the recovery codes', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const setup = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })

    const response = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .withSession(setup.session())
      .json({ code: await totpCodeAt(TEST_EPOCH, setup.body().secret) })

    response.assertStatus(200)
    const { recoveryCodes } = response.body()
    assert.sameMembers(Object.keys(response.body()), ['recoveryCodes'])
    assert.lengthOf(recoveryCodes, recoveryCodeCount)
    assert.isTrue(recoveryCodes.every((code: unknown) => isRecoveryCode(code)))
    assert.isUndefined(response.session('two_factor.setup'))
    const stored = await storedTwoFactor(user.id)
    assert.isNotNull(stored.totpSecret)
    assert.notInclude(stored.totpSecret, setup.body().secret)
    assert.notInclude(JSON.stringify(stored.recoveryCodes), recoveryCodes[0])
    const me = await client.get('/api/auth/me').loginAs(user)
    me.assertBodyContains({ data: { twoFactorEnabled: true } })
  })

  test('the next login then takes two steps, with the app or a recovery code', async ({
    client,
  }) => {
    const user = await UserFactory.create()
    const setup = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })
    const { secret } = setup.body()
    const confirm = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .withSession(setup.session())
      .json({ code: await totpCodeAt(TEST_EPOCH, secret) })
    clock.advanceSteps(1)

    const login = await client.post('/api/auth/login').json({ email: user.email, password })
    const withApp = await client
      .post('/api/auth/two-factor')
      .withSession(login.session())
      .json({ code: await totpCodeAt(clock.now(), secret) })
    const withRecoveryCode = await client
      .post('/api/auth/two-factor')
      .withSession(login.session())
      .json({ recoveryCode: confirm.body().recoveryCodes[0] })

    login.assertStatus(202)
    withApp.assertStatus(200)
    withRecoveryCode.assertStatus(200)
  })

  test('refuses a wrong code and leaves it off; the right one still works after', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.create()
    const setup = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })
    const { secret } = setup.body()

    const refused = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .withSession(setup.session())
      .json({ code: await wrongTotpCodeAt(TEST_EPOCH, secret) })

    refused.assertStatus(401)
    refused.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
    assert.deepEqual(await storedTwoFactor(user.id), off)
    const accepted = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .withSession(refused.session())
      .json({ code: await totpCodeAt(TEST_EPOCH, secret) })
    accepted.assertStatus(200)
  })

  test('refuses a malformed or missing code', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const setup = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })

    for (const body of [{}, { code: '12' }, { recoveryCode }]) {
      const response = await client
        .post('/api/account/two-factor/confirm')
        .loginAs(user)
        .withSession(setup.session())
        .json(body as never)
      response.assertStatus(422)
    }
    assert.deepEqual(await storedTwoFactor(user.id), off)
  })

  test('refuses a confirmation without a pending setup', async ({ client, assert }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .json({ code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_SETUP_EXPIRED' })
    assert.deepEqual(await storedTwoFactor(user.id), off)
  })

  test('refuses an account where it is already on and keeps its secret', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)

    const response = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .json({ code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_ALREADY_ENABLED' })
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test('the pending setup lasts its minutes, to the second', async ({ client }) => {
    const user = await UserFactory.create()
    const setup = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })
    clock.advance(twoFactorSetupMinutes * 60)

    const response = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .withSession(setup.session())
      .json({ code: await totpCodeAt(clock.now(), setup.body().secret) })

    response.assertStatus(200)
  })

  test('refuses a right code once the pending setup expired', async ({ client, assert }) => {
    const user = await UserFactory.create()
    const setup = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })
    clock.advance(twoFactorSetupMinutes * 60 + 1)

    const response = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .withSession(setup.session())
      .json({ code: await totpCodeAt(clock.now(), setup.body().secret) })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_SETUP_EXPIRED' })
    assert.deepEqual(await storedTwoFactor(user.id), off)
  })

  test("refuses the pending setup of another account's session", async ({ client, assert }) => {
    const [alice, bob] = await UserFactory.createMany(2)
    const setup = await client
      .post('/api/account/two-factor/setup')
      .loginAs(alice!)
      .json({ password })

    const response = await client
      .post('/api/account/two-factor/confirm')
      .withSession(setup.session())
      .loginAs(bob!)
      .json({ code: await totpCodeAt(TEST_EPOCH, setup.body().secret) })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_SETUP_EXPIRED' })
    assert.deepEqual(await storedTwoFactor(bob!.id), off)
    assert.deepEqual(await storedTwoFactor(alice!.id), off)
  })

  test('a second setup replaces the first secret', async ({ client }) => {
    const user = await UserFactory.create()
    const first = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .json({ password })
    const second = await client
      .post('/api/account/two-factor/setup')
      .loginAs(user)
      .withSession(first.session())
      .json({ password })

    const response = await client
      .post('/api/account/two-factor/confirm')
      .loginAs(user)
      .withSession(second.session())
      .json({ code: await totpCodeAt(TEST_EPOCH, first.body().secret) })

    response.assertStatus(401)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
  })
})

test.group('POST /api/account/two-factor/recovery-codes', (group) => {
  setupHttpGroup(group)
  const clock = useFakeClock(group)

  test('answers new codes; the old ones no longer sign in, the new ones do', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client
      .post('/api/account/two-factor/recovery-codes')
      .loginAs(user)
      .json({ password, code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(200)
    const { recoveryCodes } = response.body()
    assert.lengthOf(recoveryCodes, recoveryCodeCount)
    assert.isTrue(recoveryCodes.every((code: unknown) => isRecoveryCode(code)))
    clock.advanceSteps(1)
    const login = await client.post('/api/auth/login').json({ email: user.email, password })
    const withOld = await client
      .post('/api/auth/two-factor')
      .withSession(login.session())
      .json({ recoveryCode })
    const withNew = await client
      .post('/api/auth/two-factor')
      .withSession(login.session())
      .json({ recoveryCode: recoveryCodes[0] })
    withOld.assertStatus(401)
    withNew.assertStatus(200)
  })

  test('accepts a recovery code in place of the TOTP code', async ({ client }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client
      .post('/api/account/two-factor/recovery-codes')
      .loginAs(user)
      .json({ password, recoveryCode })

    response.assertStatus(200)
  })

  test('refuses a body without password or code, or with both codes', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)
    const code = await totpCodeAt(TEST_EPOCH)

    for (const body of [{ code }, { password }, { password, code, recoveryCode }]) {
      const response = await client
        .post('/api/account/two-factor/recovery-codes')
        .loginAs(user)
        .json(body as never)
      response.assertStatus(422)
    }
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test('refuses a wrong password, then a wrong code, with their own errors', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)

    const wrongPassword = await client
      .post('/api/account/two-factor/recovery-codes')
      .loginAs(user)
      .json({ password: 'wrong-password', code: await totpCodeAt(TEST_EPOCH) })
    const wrongCode = await client
      .post('/api/account/two-factor/recovery-codes')
      .loginAs(user)
      .json({ password, code: await wrongTotpCodeAt(TEST_EPOCH) })

    wrongPassword.assertStatus(400)
    wrongPassword.assertBodyContains({ code: 'E_INVALID_CREDENTIALS' })
    wrongCode.assertStatus(401)
    wrongCode.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test("refuses another account's code", async ({ client, assert }) => {
    const alice = await UserFactory.apply('withTwoFactor').create()
    const bob = await UserFactory.apply('withTwoFactor').create()
    await useTotpSecret(bob, OTHER_TEST_TOTP_SECRET)
    const before = await storedTwoFactor(alice.id)

    const response = await client
      .post('/api/account/two-factor/recovery-codes')
      .loginAs(alice)
      .json({ password, code: await totpCodeAt(TEST_EPOCH, OTHER_TEST_TOTP_SECRET) })

    response.assertStatus(401)
    assert.deepEqual(await storedTwoFactor(alice.id), before)
  })

  test('refuses an account where it is off', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client
      .post('/api/account/two-factor/recovery-codes')
      .loginAs(user)
      .json({ password, code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_NOT_ENABLED' })
  })
})

test.group('DELETE /api/account/two-factor', (group) => {
  setupHttpGroup(group)
  useFakeClock(group)

  test('turns it off; the next login takes one step again', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client
      .delete('/api/account/two-factor')
      .loginAs(user)
      .json({ password, code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(204)
    assert.deepEqual(await storedTwoFactor(user.id), off)
    const login = await client.post('/api/auth/login').json({ email: user.email, password })
    login.assertStatus(200)
    login.assertBodyContains({ data: { twoFactorEnabled: false } })
  })

  test('accepts a recovery code in place of the TOTP code', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()

    const response = await client
      .delete('/api/account/two-factor')
      .loginAs(user)
      .json({ password, recoveryCode })

    response.assertStatus(204)
    assert.deepEqual(await storedTwoFactor(user.id), off)
  })

  test('refuses a body without password or code and leaves it on', async ({ client, assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)
    const code = await totpCodeAt(TEST_EPOCH)

    for (const body of [{}, { code }, { password }, { password, code: 'abc' }]) {
      const response = await client
        .delete('/api/account/two-factor')
        .loginAs(user)
        .json(body as never)
      response.assertStatus(422)
    }
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test('refuses a wrong password, then a wrong code, and leaves it on', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)

    const wrongPassword = await client
      .delete('/api/account/two-factor')
      .loginAs(user)
      .json({ password: 'wrong-password', code: await totpCodeAt(TEST_EPOCH) })
    const wrongCode = await client
      .delete('/api/account/two-factor')
      .loginAs(user)
      .json({ password, code: await wrongTotpCodeAt(TEST_EPOCH) })

    wrongPassword.assertStatus(400)
    wrongPassword.assertBodyContains({ code: 'E_INVALID_CREDENTIALS' })
    wrongCode.assertStatus(401)
    wrongCode.assertBodyContains({ code: 'E_TWO_FACTOR_INVALID_CODE' })
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test("refuses another account's code and touches neither account", async ({ client, assert }) => {
    const alice = await UserFactory.apply('withTwoFactor').create()
    const bob = await UserFactory.apply('withTwoFactor').create()
    await useTotpSecret(bob, OTHER_TEST_TOTP_SECRET)
    const before = [await storedTwoFactor(alice.id), await storedTwoFactor(bob.id)]

    const response = await client
      .delete('/api/account/two-factor')
      .loginAs(alice)
      .json({ password, code: await totpCodeAt(TEST_EPOCH, OTHER_TEST_TOTP_SECRET) })

    response.assertStatus(401)
    assert.deepEqual([await storedTwoFactor(alice.id), await storedTwoFactor(bob.id)], before)
  })

  test('refuses an account where it is off', async ({ client }) => {
    const user = await UserFactory.create()

    const response = await client
      .delete('/api/account/two-factor')
      .loginAs(user)
      .json({ password, code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(409)
    response.assertBodyContains({ code: 'E_TWO_FACTOR_NOT_ENABLED' })
  })

  test('blocks the account after the allowed wrong codes, even for the right one', async ({
    client,
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    for (let attempt = 0; attempt < twoFactorAttempts.perAccount; attempt++) {
      await client.delete('/api/account/two-factor').loginAs(user).json({ password, code: wrong })
    }

    const response = await client
      .delete('/api/account/two-factor')
      .loginAs(user)
      .json({ password, code: await totpCodeAt(TEST_EPOCH) })

    response.assertStatus(429)
    assert.isNotNull(await storedTotpSecret(user.id))
  })
})
