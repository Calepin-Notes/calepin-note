import { test } from '@japa/runner'
import { brand } from '@calepin/shared/brand'
import { totpPeriodSeconds } from '@calepin/shared'
import TotpService from '#services/totp_service'
import { totpStepAt } from '#helpers/two_factor'
import { DEFAULT_TEST_TOTP_SECRET as secret } from '#database/factories/user_factory'
import {
  FakeClock,
  OTHER_TEST_TOTP_SECRET,
  TEST_EPOCH,
  totpCodeAt,
  wrongTotpCodeAt,
} from '#tests/utils/two_factor'

/** RFC 6238 appendix B: SHA-1 secret "12345678901234567890", 8-digit vectors cut to 6. */
const rfcSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
const rfcVectors = [
  { time: 59, code: '287082' },
  { time: 1111111109, code: '081804' },
  { time: 1234567890, code: '005924' },
  { time: 2000000000, code: '279037' },
]

function serviceAt(seconds: number = TEST_EPOCH) {
  const clock = new FakeClock(seconds)
  return { clock, totp: new TotpService(clock) }
}

test.group('TotpService', () => {
  test('generates distinct Base32 secrets of 160 bits', ({ assert }) => {
    const { totp } = serviceAt()

    const first = totp.generateSecret()

    assert.match(first, /^[A-Z2-7]{32}$/)
    assert.notEqual(first, totp.generateSecret())
  })

  test('builds an otpauth URI with the product as issuer and the e-mail as label', ({ assert }) => {
    const { totp } = serviceAt()

    const url = new URL(totp.otpauthUrl('alice@example.test', secret))

    assert.equal(url.protocol, 'otpauth:')
    assert.equal(url.host, 'totp')
    assert.equal(decodeURIComponent(url.pathname), `/${brand.name}:alice@example.test`)
    assert.equal(url.searchParams.get('secret'), secret)
    assert.equal(url.searchParams.get('issuer'), brand.name)
  })

  for (const vector of rfcVectors) {
    test(`accepts the RFC 6238 code of time ${vector.time}`, async ({ assert }) => {
      const { totp } = serviceAt(vector.time)

      const step = await totp.check(rfcSecret, vector.code)

      assert.equal(step, totpStepAt(vector.time))
    })
  }

  test('accepts the current code anywhere in its time step', async ({ assert }) => {
    const { totp, clock } = serviceAt()
    const code = await totpCodeAt(TEST_EPOCH)
    clock.advance(totpPeriodSeconds - 1)

    assert.equal(await totp.check(secret, code), totpStepAt(TEST_EPOCH))
  })

  test('accepts one step of clock drift on each side and names the step of the code', async ({
    assert,
  }) => {
    const { totp } = serviceAt()
    const previous = await totpCodeAt(TEST_EPOCH - totpPeriodSeconds)
    const next = await totpCodeAt(TEST_EPOCH + totpPeriodSeconds)

    assert.equal(await totp.check(secret, previous), totpStepAt(TEST_EPOCH) - 1)
    assert.equal(await totp.check(secret, next), totpStepAt(TEST_EPOCH) + 1)
  })

  test('refuses two steps of drift, on either side', async ({ assert }) => {
    const { totp } = serviceAt()
    const tooOld = await totpCodeAt(TEST_EPOCH - 2 * totpPeriodSeconds)
    const tooEarly = await totpCodeAt(TEST_EPOCH + 2 * totpPeriodSeconds)

    assert.isNull(await totp.check(secret, tooOld))
    assert.isNull(await totp.check(secret, tooEarly))
  })

  test('refuses a wrong code and the code of another secret', async ({ assert }) => {
    const { totp } = serviceAt()

    assert.isNull(await totp.check(secret, await wrongTotpCodeAt(TEST_EPOCH)))
    assert.isNull(await totp.check(OTHER_TEST_TOTP_SECRET, await totpCodeAt(TEST_EPOCH)))
  })

  test('refuses a malformed code without throwing', async ({ assert }) => {
    const { totp } = serviceAt()

    assert.isNull(await totp.check(secret, ''))
    assert.isNull(await totp.check(secret, '12345'))
    assert.isNull(await totp.check(secret, '1234567'))
    assert.isNull(await totp.check(secret, 'abcdef'))
  })

  test('refuses the code of a step already accepted, and of the steps before it', async ({
    assert,
  }) => {
    const { totp } = serviceAt()
    const current = totpStepAt(TEST_EPOCH)
    const code = await totpCodeAt(TEST_EPOCH)
    const previous = await totpCodeAt(TEST_EPOCH - totpPeriodSeconds)

    assert.isNull(await totp.check(secret, code, { afterStep: current }))
    assert.isNull(await totp.check(secret, previous, { afterStep: current }))
    assert.equal(await totp.check(secret, code, { afterStep: current - 1 }), current)
  })

  test('accepts the next code after the current one was used', async ({ assert }) => {
    const { totp, clock } = serviceAt()
    const current = totpStepAt(TEST_EPOCH)
    clock.advanceSteps(1)

    const step = await totp.check(secret, await totpCodeAt(clock.now()), { afterStep: current })

    assert.equal(step, current + 1)
  })

  test('refuses, without throwing, when the last accepted step is ahead of the clock', async ({
    assert,
  }) => {
    const { totp } = serviceAt()
    const code = await totpCodeAt(TEST_EPOCH)

    assert.isNull(await totp.check(secret, code, { afterStep: totpStepAt(TEST_EPOCH) + 1 }))
    assert.isNull(await totp.check(secret, code, { afterStep: totpStepAt(TEST_EPOCH) + 500 }))
  })
})
