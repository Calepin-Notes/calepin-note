import { test } from '@japa/runner'
import { isRecoveryCode, recoveryCodeCount, twoFactorChallengeMinutes } from '@calepin/shared'
import { twoFactorSetupMinutes } from '#constants/two_factor'
import {
  generateRecoveryCode,
  generateRecoveryCodes,
  hasUnusedTotpStep,
  isChallengeFresh,
  isSetupFresh,
  parsePendingSetup,
  parsePendingSignIn,
  recoveryCodeAlphabet,
  totpSecretPurpose,
  totpStepAt,
} from '#helpers/two_factor'

test.group('helpers / two_factor: recovery codes', () => {
  test('the alphabet has no look-alike character and no duplicate', ({ assert }) => {
    assert.notMatch(recoveryCodeAlphabet, /[01OIL]/)
    assert.lengthOf(new Set(recoveryCodeAlphabet), recoveryCodeAlphabet.length)
    assert.lengthOf(recoveryCodeAlphabet, 31)
  })

  test('every character of the alphabet fits the shared pattern', ({ assert }) => {
    for (const [index] of [...recoveryCodeAlphabet].entries()) {
      assert.isTrue(isRecoveryCode(generateRecoveryCode(() => index)))
    }
  })

  test('builds the code from the picked indexes, in two groups of five', ({ assert }) => {
    const picks = [0, 1, 2, 3, 4, 30, 29, 28, 27, 26]

    const code = generateRecoveryCode(() => picks.shift()!)

    assert.equal(code, 'ABCDE-98765')
  })

  test('asks the random source for an index below the alphabet length', ({ assert }) => {
    const asked: number[] = []

    generateRecoveryCode((max) => {
      asked.push(max)
      return 0
    })

    assert.deepEqual(
      asked,
      Array.from({ length: 10 }, () => recoveryCodeAlphabet.length)
    )
  })

  test('generates the shared number of distinct, well-formed codes by default', ({ assert }) => {
    const codes = generateRecoveryCodes()

    assert.lengthOf(codes, recoveryCodeCount)
    assert.lengthOf(new Set(codes), recoveryCodeCount)
    assert.isTrue(codes.every((code) => isRecoveryCode(code)))
  })

  test('two sets share no code', ({ assert }) => {
    const first = generateRecoveryCodes()
    const second = generateRecoveryCodes()

    assert.isEmpty(first.filter((code) => second.includes(code)))
  })

  test('draws again when the random source repeats a code', ({ assert }) => {
    // Twenty zeros give the same code twice; the following picks differ.
    let calls = 0
    const pick = () => (calls++ < 20 ? 0 : 1)

    const codes = generateRecoveryCodes(2, pick)

    assert.deepEqual(codes, ['AAAAA-AAAAA', 'BBBBB-BBBBB'])
  })
})

test.group('helpers / two_factor: pending state', () => {
  test('a challenge is fresh up to its last second, not after', ({ assert }) => {
    const limit = twoFactorChallengeMinutes * 60

    assert.isTrue(isChallengeFresh(1000, 1000))
    assert.isTrue(isChallengeFresh(1000, 1000 + limit))
    assert.isFalse(isChallengeFresh(1000, 1000 + limit + 1))
  })

  test('a challenge started in the future is not trusted', ({ assert }) => {
    assert.isFalse(isChallengeFresh(1001, 1000))
  })

  test('a setup is fresh up to its last second, not after', ({ assert }) => {
    const limit = twoFactorSetupMinutes * 60

    assert.isTrue(isSetupFresh(1000, 1000 + limit))
    assert.isFalse(isSetupFresh(1000, 1000 + limit + 1))
    assert.isFalse(isSetupFresh(1001, 1000))
  })

  test('reads a pending sign-in back, without extra fields', ({ assert }) => {
    const parsed = parsePendingSignIn({ userId: 'u1', startedAt: 12, other: true })

    assert.deepEqual(parsed, { userId: 'u1', startedAt: 12 })
  })

  test('refuses an absent or malformed pending sign-in', ({ assert }) => {
    assert.isNull(parsePendingSignIn(undefined))
    assert.isNull(parsePendingSignIn(null))
    assert.isNull(parsePendingSignIn('u1'))
    assert.isNull(parsePendingSignIn({ userId: 'u1' }))
    assert.isNull(parsePendingSignIn({ userId: 1, startedAt: 12 }))
    assert.isNull(parsePendingSignIn({ userId: 'u1', startedAt: '12' }))
  })

  test('reads a pending setup back', ({ assert }) => {
    const parsed = parsePendingSetup({ userId: 'u1', encryptedSecret: 'abc', startedAt: 5 })

    assert.deepEqual(parsed, { userId: 'u1', encryptedSecret: 'abc', startedAt: 5 })
  })

  test('refuses an absent or malformed pending setup', ({ assert }) => {
    assert.isNull(parsePendingSetup(undefined))
    assert.isNull(parsePendingSetup({ userId: 'u1', startedAt: 5 }))
    assert.isNull(parsePendingSetup({ userId: 'u1', encryptedSecret: 'abc' }))
    assert.isNull(parsePendingSetup({ encryptedSecret: 'abc', startedAt: 5 }))
  })
})

test.group('helpers / two_factor: TOTP steps', () => {
  test('a time step lasts thirty seconds', ({ assert }) => {
    assert.equal(totpStepAt(0), 0)
    assert.equal(totpStepAt(29), 0)
    assert.equal(totpStepAt(30), 1)
    assert.equal(totpStepAt(1_800_000_010), 60_000_000)
  })

  test('any step is unused while none was accepted', ({ assert }) => {
    assert.isTrue(hasUnusedTotpStep(null, 100, 1))
    assert.isTrue(hasUnusedTotpStep(undefined, 100, 1))
  })

  test('steps remain until the last accepted one reaches the end of the window', ({ assert }) => {
    assert.isTrue(hasUnusedTotpStep(99, 100, 1))
    assert.isTrue(hasUnusedTotpStep(100, 100, 1))
    assert.isFalse(hasUnusedTotpStep(101, 100, 1))
    assert.isFalse(hasUnusedTotpStep(150, 100, 1))
  })

  test('the purpose of a secret names its account', ({ assert }) => {
    assert.notEqual(totpSecretPurpose('a'), totpSecretPurpose('b'))
    assert.include(totpSecretPurpose('a'), 'a')
  })
})
