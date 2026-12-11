import { expect, test } from 'vitest'
import { useTwoFactorCode } from './useTwoFactorCode'

test('starts empty, asking for a code of the app', () => {
  const code = useTwoFactorCode()

  expect(code.mode.value).toBe('code')
  expect(code.input.value).toBeNull()
  expect(code.malformedKey.value).toBe('auth.twoFactor.malformedCode')
})

test('gives the body to send once the code is complete', () => {
  const code = useTwoFactorCode()

  code.text.value = '123 456'

  expect(code.input.value).toEqual({ code: '123456' })
})

test('reads what is typed as a recovery code when asked', () => {
  const code = useTwoFactorCode()
  code.mode.value = 'recovery'
  code.text.value = 'k7qmx 4tprd'

  expect(code.input.value).toEqual({ recoveryCode: 'K7QMX-4TPRD' })
  expect(code.malformedKey.value).toBe('auth.twoFactor.malformedRecoveryCode')
})

test('goes back to an empty code of the app', () => {
  const code = useTwoFactorCode()
  code.mode.value = 'recovery'
  code.text.value = 'K7QMX-4TPRD'

  code.reset()

  expect(code.mode.value).toBe('code')
  expect(code.text.value).toBe('')
})
