import { test } from '@japa/runner'
import hash from '@adonisjs/core/services/hash'
import limiter from '@adonisjs/limiter/services/main'
import { errors as limiterErrors } from '@adonisjs/limiter'
import testUtils from '@adonisjs/core/services/test_utils'
import { isRecoveryCode, recoveryCodeCount, totpPeriodSeconds } from '@calepin/shared'
import TotpService from '#services/totp_service'
import TotpSecretVault from '#services/totp_secret_vault'
import TwoFactorService from '#services/two_factor_service'
import { totpStepAt } from '#helpers/two_factor'
import { twoFactorAttempts } from '#constants/two_factor'
import { InvalidCredentialsError } from '#exceptions/auth_errors'
import {
  InvalidTwoFactorCodeError,
  TwoFactorAlreadyEnabledError,
  TwoFactorChallengeExpiredError,
  TwoFactorNotEnabledError,
} from '#exceptions/two_factor_errors'
import {
  DEFAULT_TEST_PASSWORD,
  DEFAULT_TEST_RECOVERY_CODES,
  UserFactory,
} from '#database/factories/user_factory'
import {
  errorOf,
  FakeClock,
  OTHER_TEST_TOTP_SECRET,
  storedLastStep,
  storedRecoveryCodes,
  storedTotpSecret,
  storedTwoFactor,
  TEST_EPOCH,
  totpCodeAt,
  useTotpSecret,
  wrongTotpCodeAt,
} from '#tests/utils/two_factor'

const password = DEFAULT_TEST_PASSWORD
const [recoveryCode, otherRecoveryCode] = DEFAULT_TEST_RECOVERY_CODES

/** A sign-in attempt on the account, from one address unless told otherwise. */
function from(userId: string, ip: string = '203.0.113.1') {
  return { userId, ip }
}

function subject() {
  const clock = new FakeClock()
  const vault = new TotpSecretVault()
  return { clock, vault, service: new TwoFactorService(new TotpService(clock), vault) }
}

function setupGroup(group: Parameters<Parameters<typeof test.group>[1]>[0]) {
  group.each.setup(() => testUtils.db().withGlobalTransaction())
  group.each.setup(() => limiter.clear())
}

test.group('TwoFactorService: enrolment', (group) => {
  setupGroup(group)

  test('beginSetup answers a secret and its URI, and stores nothing', async ({ assert }) => {
    const user = await UserFactory.merge({ email: 'alice@example.test' }).create()
    const { service } = subject()

    const setup = await service.beginSetup(user, password)

    assert.match(setup.secret, /^[A-Z2-7]{32}$/)
    assert.include(setup.otpauthUrl, `secret=${setup.secret}`)
    assert.include(decodeURIComponent(setup.otpauthUrl), 'alice@example.test')
    assert.deepEqual(await storedTwoFactor(user.id), {
      totpSecret: null,
      recoveryCodes: null,
      totpLastStep: null,
    })
  })

  test('beginSetup refuses a wrong password', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = subject()

    const error = await errorOf(() => service.beginSetup(user, 'wrong-password'))

    assert.instanceOf(error, InvalidCredentialsError)
  })

  test('beginSetup refuses an account where it is already on', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    const error = await errorOf(() => service.beginSetup(user, password))

    assert.instanceOf(error, TwoFactorAlreadyEnabledError)
  })

  test('a refusal that is not a wrong password or code is not counted as an attempt', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const refusals = twoFactorAttempts.perAccount + 2

    const errors: unknown[] = []
    for (let index = 0; index < refusals; index += 1) {
      // One after the other: each refusal gives its attempt back before the next.
      errors.push(await errorOf(() => service.confirmSetup(user, OTHER_TEST_TOTP_SECRET, '000000')))
    }

    assert.isTrue(errors.every((error) => error instanceof TwoFactorAlreadyEnabledError))
  })

  test('confirmSetup turns it on: secret encrypted, codes hashed, step recorded', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const { service, vault } = subject()
    const { secret } = await service.beginSetup(user, password)

    const codes = await service.confirmSetup(user, secret, await totpCodeAt(TEST_EPOCH, secret))

    const stored = await storedTwoFactor(user.id)
    assert.notInclude(stored.totpSecret, secret)
    assert.equal(vault.open(user.id, stored.totpSecret!), secret)
    assert.equal(stored.totpLastStep, totpStepAt(TEST_EPOCH))
    assert.lengthOf(codes, recoveryCodeCount)
    assert.isTrue(codes.every((code) => isRecoveryCode(code)))
    assert.lengthOf(stored.recoveryCodes!, recoveryCodeCount)
    assert.isEmpty(stored.recoveryCodes!.filter((hashed) => codes.includes(hashed)))
    assert.isTrue(await hash.verify(stored.recoveryCodes![0]!, codes[0]!))
  })

  test('confirmSetup refuses a wrong code and leaves it off', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = subject()
    const { secret } = await service.beginSetup(user, password)

    const error = await errorOf(async () =>
      service.confirmSetup(user, secret, await wrongTotpCodeAt(TEST_EPOCH, secret))
    )

    assert.instanceOf(error, InvalidTwoFactorCodeError)
    assert.isNull(await storedTotpSecret(user.id))
  })

  test('confirmSetup refuses an account where it is already on and keeps its secret', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)
    const { service } = subject()

    const error = await errorOf(async () =>
      service.confirmSetup(
        user,
        OTHER_TEST_TOTP_SECRET,
        await totpCodeAt(TEST_EPOCH, OTHER_TEST_TOTP_SECRET)
      )
    )

    assert.instanceOf(error, TwoFactorAlreadyEnabledError)
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test('the code that confirmed the setup cannot sign in afterwards', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = subject()
    const { secret } = await service.beginSetup(user, password)
    const code = await totpCodeAt(TEST_EPOCH, secret)
    await service.confirmSetup(user, secret, code)

    const error = await errorOf(() => service.verifySignIn(from(user.id), { code }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })
})

test.group('TwoFactorService.verifySignIn', (group) => {
  setupGroup(group)

  test('answers the user for the current code and records its step', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    const signedIn = await service.verifySignIn(from(user.id), {
      code: await totpCodeAt(TEST_EPOCH),
    })

    assert.equal(signedIn.id, user.id)
    assert.equal(await storedLastStep(user.id), totpStepAt(TEST_EPOCH))
  })

  test('accepts a code one step behind the server clock', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH - totpPeriodSeconds)

    await service.verifySignIn(from(user.id), { code })

    assert.equal(await storedLastStep(user.id), totpStepAt(TEST_EPOCH) - 1)
  })

  test('accepts a code one step ahead of the server clock', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH + totpPeriodSeconds)

    await service.verifySignIn(from(user.id), { code })

    assert.equal(await storedLastStep(user.id), totpStepAt(TEST_EPOCH) + 1)
  })

  test('refuses a code two steps away, behind or ahead', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const tooOld = await totpCodeAt(TEST_EPOCH - 2 * totpPeriodSeconds)
    const tooEarly = await totpCodeAt(TEST_EPOCH + 2 * totpPeriodSeconds)

    const errors = [
      await errorOf(() => service.verifySignIn(from(user.id), { code: tooOld })),
      await errorOf(() => service.verifySignIn(from(user.id), { code: tooEarly })),
    ]

    assert.instanceOf(errors[0], InvalidTwoFactorCodeError)
    assert.instanceOf(errors[1], InvalidTwoFactorCodeError)
    assert.isNull(await storedLastStep(user.id))
  })

  test('a code that was valid expires once the clock moved two steps', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service, clock } = subject()
    const code = await totpCodeAt(TEST_EPOCH)
    clock.advanceSteps(2)

    const error = await errorOf(() => service.verifySignIn(from(user.id), { code }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })

  test('refuses a code accepted once (replay)', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH)
    await service.verifySignIn(from(user.id), { code })

    const error = await errorOf(() => service.verifySignIn(from(user.id), { code }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })

  test('refuses the code of an earlier step once a later one was accepted', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    await service.verifySignIn(from(user.id), { code: await totpCodeAt(TEST_EPOCH) })
    const earlier = await totpCodeAt(TEST_EPOCH - totpPeriodSeconds)

    const error = await errorOf(() => service.verifySignIn(from(user.id), { code: earlier }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })

  test('accepts the code of the next step after a first sign-in', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service, clock } = subject()
    await service.verifySignIn(from(user.id), { code: await totpCodeAt(TEST_EPOCH) })
    clock.advanceSteps(1)

    const signedIn = await service.verifySignIn(from(user.id), {
      code: await totpCodeAt(clock.now()),
    })

    assert.equal(signedIn.id, user.id)
  })

  test('refuses, without failing, when the clock went back behind the last accepted step', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service, clock } = subject()
    await service.verifySignIn(from(user.id), { code: await totpCodeAt(TEST_EPOCH) })
    clock.advanceSteps(-10)

    const error = await errorOf(async () =>
      service.verifySignIn(from(user.id), { code: await totpCodeAt(clock.now()) })
    )

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })

  test('refuses a wrong code', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    const error = await errorOf(async () =>
      service.verifySignIn(from(user.id), { code: await wrongTotpCodeAt(TEST_EPOCH) })
    )

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })

  test("refuses another account's code", async ({ assert }) => {
    const alice = await UserFactory.apply('withTwoFactor').create()
    const bob = await UserFactory.apply('withTwoFactor').create()
    await useTotpSecret(bob, OTHER_TEST_TOTP_SECRET)
    const { service } = subject()
    const bobCode = await totpCodeAt(TEST_EPOCH, OTHER_TEST_TOTP_SECRET)

    const error = await errorOf(() => service.verifySignIn(from(alice.id), { code: bobCode }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
    assert.isNull(await storedLastStep(bob.id))
  })

  test('a stored secret copied to another account does not work there', async ({ assert }) => {
    const alice = await UserFactory.apply('withTwoFactor').create()
    const bob = await UserFactory.apply('withTwoFactor').create()
    bob.totpSecret = alice.totpSecret
    await bob.save()
    const { service } = subject()

    const error = await errorOf(async () =>
      service.verifySignIn(from(bob.id), { code: await totpCodeAt(TEST_EPOCH) })
    )

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })

  test('accepts a recovery code and consumes it', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    const signedIn = await service.verifySignIn(from(user.id), { recoveryCode })

    const stored = await storedTwoFactor(user.id)
    assert.equal(signedIn.id, user.id)
    assert.lengthOf(stored.recoveryCodes!, DEFAULT_TEST_RECOVERY_CODES.length - 1)
    assert.isNull(stored.totpLastStep)
  })

  test('refuses a recovery code used once, and still accepts another', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    await service.verifySignIn(from(user.id), { recoveryCode })

    const error = await errorOf(() => service.verifySignIn(from(user.id), { recoveryCode }))
    const signedIn = await service.verifySignIn(from(user.id), { recoveryCode: otherRecoveryCode })

    assert.instanceOf(error, InvalidTwoFactorCodeError)
    assert.equal(signedIn.id, user.id)
  })

  test('refuses an unknown recovery code and consumes none', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    const error = await errorOf(() =>
      service.verifySignIn(from(user.id), { recoveryCode: 'AAAAA-AAAAA' })
    )

    assert.instanceOf(error, InvalidTwoFactorCodeError)
    assert.lengthOf(await storedRecoveryCodes(user.id), DEFAULT_TEST_RECOVERY_CODES.length)
  })

  test('treats an unknown or unprotected account as an expired challenge', async ({ assert }) => {
    const unprotected = await UserFactory.create()
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH)

    const errors = [
      await errorOf(() =>
        service.verifySignIn(from('0190c0de-0000-7000-8000-00000000abcd'), { code })
      ),
      await errorOf(() => service.verifySignIn(from(unprotected.id), { code })),
    ]

    for (const error of errors) {
      assert.instanceOf(error, TwoFactorChallengeExpiredError)
    }
  })

  test('answers an account pending deletion: opening the session refuses it', async ({
    assert,
  }) => {
    const deleted = await UserFactory.apply('withTwoFactor').apply('deleted').create()
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH)

    const account = await service.verifySignIn(from(deleted.id), { code })

    assert.equal(account.id, deleted.id)
    assert.isNotNull(account.deletedAt)
  })

  test('blocks an address on the account after its wrong codes, even for the right one', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    for (let attempt = 0; attempt < twoFactorAttempts.signInPerAccountAndIp; attempt++) {
      await errorOf(() => service.verifySignIn(from(user.id), { code: wrong }))
    }

    const error = await errorOf(async () =>
      service.verifySignIn(from(user.id), { code: await totpCodeAt(TEST_EPOCH) })
    )
    const withRecoveryCode = await errorOf(() =>
      service.verifySignIn(from(user.id), { recoveryCode })
    )

    assert.instanceOf(error, limiterErrors.E_TOO_MANY_REQUESTS)
    assert.instanceOf(withRecoveryCode, limiterErrors.E_TOO_MANY_REQUESTS)
    assert.isNull(await storedLastStep(user.id))
  })

  test('does not block another account', async ({ assert }) => {
    const [alice, bob] = await UserFactory.apply('withTwoFactor').createMany(2)
    const { service } = subject()
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    for (let attempt = 0; attempt <= twoFactorAttempts.signInPerAccountAndIp; attempt++) {
      await errorOf(() => service.verifySignIn(from(alice!.id), { code: wrong }))
    }

    const signedIn = await service.verifySignIn(from(bob!.id), {
      code: await totpCodeAt(TEST_EPOCH),
    })

    assert.equal(signedIn.id, bob!.id)
  })

  test('a right code forgets the wrong ones before it', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service, clock } = subject()
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    const failBelowTheLimit = async () => {
      for (let attempt = 0; attempt < twoFactorAttempts.signInPerAccountAndIp - 1; attempt++) {
        await errorOf(() => service.verifySignIn(from(user.id), { code: wrong }))
      }
    }
    await failBelowTheLimit()
    await service.verifySignIn(from(user.id), { code: await totpCodeAt(TEST_EPOCH) })
    await failBelowTheLimit()
    clock.advanceSteps(1)

    const signedIn = await service.verifySignIn(from(user.id), {
      code: await totpCodeAt(clock.now()),
    })

    assert.equal(signedIn.id, user.id)
  })

  test('an address blocked on an account leaves the other addresses a way in', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    for (let attempt = 0; attempt <= twoFactorAttempts.signInPerAccountAndIp; attempt++) {
      await errorOf(() => service.verifySignIn(from(user.id, '198.51.100.7'), { code: wrong }))
    }

    const signedIn = await service.verifySignIn(from(user.id), {
      code: await totpCodeAt(TEST_EPOCH),
    })

    assert.equal(signedIn.id, user.id)
  })

  test('blocks the account, all addresses together, after its wider limit', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    for (let attempt = 0; attempt < twoFactorAttempts.signInPerAccount; attempt++) {
      await errorOf(() =>
        service.verifySignIn(from(user.id, `198.51.100.${attempt}`), { code: wrong })
      )
    }

    const error = await errorOf(async () =>
      service.verifySignIn(from(user.id), { code: await totpCodeAt(TEST_EPOCH) })
    )

    assert.instanceOf(error, limiterErrors.E_TOO_MANY_REQUESTS)
    assert.isNull(await storedLastStep(user.id))
  })

  test('wrong codes at the sign-in do not block the account routes', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)
    for (let attempt = 0; attempt < twoFactorAttempts.signInPerAccount; attempt++) {
      await errorOf(() =>
        service.verifySignIn(from(user.id, `198.51.100.${attempt}`), { code: wrong })
      )
    }

    await service.disable(user, { password, code: await totpCodeAt(TEST_EPOCH) })

    assert.isNull(await storedTotpSecret(user.id))
  })
})

test.group('TwoFactorService: recovery codes and turning off', (group) => {
  setupGroup(group)

  test('regenerateRecoveryCodes answers new codes and the old ones stop working', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service, clock } = subject()

    const codes = await service.regenerateRecoveryCodes(user, {
      password,
      code: await totpCodeAt(TEST_EPOCH),
    })

    clock.advanceSteps(1)
    const withOld = await errorOf(() => service.verifySignIn(from(user.id), { recoveryCode }))
    const withNew = await service.verifySignIn(from(user.id), { recoveryCode: codes[0] })
    assert.lengthOf(codes, recoveryCodeCount)
    assert.isTrue(codes.every((code) => isRecoveryCode(code)))
    assert.instanceOf(withOld, InvalidTwoFactorCodeError)
    assert.equal(withNew.id, user.id)
  })

  test('regenerateRecoveryCodes accepts a recovery code instead of a TOTP code', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    const codes = await service.regenerateRecoveryCodes(user, { password, recoveryCode })

    assert.lengthOf(codes, recoveryCodeCount)
    assert.lengthOf(await storedRecoveryCodes(user.id), recoveryCodeCount)
  })

  test('regenerateRecoveryCodes refuses a wrong password, even with a right code', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)
    const { service } = subject()

    const error = await errorOf(async () =>
      service.regenerateRecoveryCodes(user, {
        password: 'wrong-password',
        code: await totpCodeAt(TEST_EPOCH),
      })
    )

    assert.instanceOf(error, InvalidCredentialsError)
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test('regenerateRecoveryCodes refuses a wrong code and keeps the codes', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)
    const { service } = subject()

    const error = await errorOf(async () =>
      service.regenerateRecoveryCodes(user, {
        password,
        code: await wrongTotpCodeAt(TEST_EPOCH),
      })
    )

    assert.instanceOf(error, InvalidTwoFactorCodeError)
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test('regenerateRecoveryCodes refuses a replayed code', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH)
    await service.verifySignIn(from(user.id), { code })

    const error = await errorOf(() => service.regenerateRecoveryCodes(user, { password, code }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })

  test('regenerateRecoveryCodes and disable refuse an account where it is off', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const { service } = subject()
    const input = { password, code: await totpCodeAt(TEST_EPOCH) }

    const errors = [
      await errorOf(() => service.regenerateRecoveryCodes(user, input)),
      await errorOf(() => service.disable(user, input)),
    ]

    assert.instanceOf(errors[0], TwoFactorNotEnabledError)
    assert.instanceOf(errors[1], TwoFactorNotEnabledError)
  })

  test('disable erases the secret, the recovery codes and the last step', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    await service.disable(user, { password, code: await totpCodeAt(TEST_EPOCH) })

    assert.deepEqual(await storedTwoFactor(user.id), {
      totpSecret: null,
      recoveryCodes: null,
      totpLastStep: null,
    })
  })

  test('disable accepts a recovery code', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    await service.disable(user, { password, recoveryCode })

    assert.isNull(await storedTotpSecret(user.id))
  })

  test('disable refuses a wrong password or a wrong code and leaves it on', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const before = await storedTwoFactor(user.id)
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH)
    const wrong = await wrongTotpCodeAt(TEST_EPOCH)

    const wrongPassword = await errorOf(() =>
      service.disable(user, { password: 'wrong-password', code })
    )
    const wrongCode = await errorOf(() => service.disable(user, { password, code: wrong }))

    assert.instanceOf(wrongPassword, InvalidCredentialsError)
    assert.instanceOf(wrongCode, InvalidTwoFactorCodeError)
    assert.deepEqual(await storedTwoFactor(user.id), before)
  })

  test("disable refuses another account's code", async ({ assert }) => {
    const alice = await UserFactory.apply('withTwoFactor').create()
    const bob = await UserFactory.apply('withTwoFactor').create()
    await useTotpSecret(bob, OTHER_TEST_TOTP_SECRET)
    const { service } = subject()
    const bobCode = await totpCodeAt(TEST_EPOCH, OTHER_TEST_TOTP_SECRET)

    const error = await errorOf(() => service.disable(alice, { password, code: bobCode }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
    assert.isNotNull(await storedTotpSecret(alice.id))
  })

  test('wrong passwords and codes on the account routes count against the account', async ({
    assert,
  }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH)
    for (let attempt = 0; attempt < twoFactorAttempts.perAccount; attempt++) {
      await errorOf(() => service.disable(user, { password: 'wrong-password', code }))
    }

    const error = await errorOf(() => service.disable(user, { password, code }))

    assert.instanceOf(error, limiterErrors.E_TOO_MANY_REQUESTS)
    assert.isNotNull(await storedTotpSecret(user.id))
  })
})

test.group('TwoFactorService.disableByEmail', (group) => {
  setupGroup(group)

  test('turns it off for the account of the address, whatever its case', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor')
      .merge({ email: 'alice@example.test', totpLastStep: 12 })
      .create()
    const other = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    const outcome = await service.disableByEmail(' Alice@Example.test ')

    assert.equal(outcome, 'disabled')
    assert.deepEqual(await storedTwoFactor(user.id), {
      totpSecret: null,
      recoveryCodes: null,
      totpLastStep: null,
    })
    assert.isNotNull(await storedTotpSecret(other.id))
  })

  test('reports an account where it is not on', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = subject()

    assert.equal(await service.disableByEmail(user.email), 'not_enabled')
  })

  test('reports an unknown address', async ({ assert }) => {
    const { service } = subject()

    assert.equal(await service.disableByEmail('ghost@example.test'), 'unknown_account')
  })
})

test.group('TwoFactorService.confirmIdentity', (group) => {
  setupGroup(group)

  test('accepts the right password of an account without two-factor', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = subject()

    const error = await errorOf(() => service.confirmIdentity(user, { password }))

    assert.isUndefined(error)
  })

  test('refuses a wrong password', async ({ assert }) => {
    const user = await UserFactory.create()
    const { service } = subject()

    const error = await errorOf(() => service.confirmIdentity(user, { password: 'wrong-password' }))

    assert.instanceOf(error, InvalidCredentialsError)
  })

  test('with two-factor on, refuses the password alone', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()

    const error = await errorOf(() => service.confirmIdentity(user, { password }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })

  test('with two-factor on, accepts a right code and spends it', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const code = await totpCodeAt(TEST_EPOCH)

    await service.confirmIdentity(user, { password, code })
    const again = await errorOf(() => service.confirmIdentity(user, { password, code }))

    assert.equal(await storedLastStep(user.id), totpStepAt(TEST_EPOCH))
    assert.instanceOf(again, InvalidTwoFactorCodeError)
  })

  test('with two-factor on, refuses a wrong code', async ({ assert }) => {
    const user = await UserFactory.apply('withTwoFactor').create()
    const { service } = subject()
    const code = await wrongTotpCodeAt(TEST_EPOCH)

    const error = await errorOf(() => service.confirmIdentity(user, { password, code }))

    assert.instanceOf(error, InvalidTwoFactorCodeError)
  })
})
