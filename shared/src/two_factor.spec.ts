import { expect, test } from 'vitest'
import {
  isRecoveryCode,
  isTotpCode,
  normalizeRecoveryCode,
  normalizeTotpCode,
} from './two_factor.js'

test('removes the spaces of a typed TOTP code', () => {
  expect(normalizeTotpCode(' 123 456 ')).toBe('123456')
})

test('accepts six digits only as a TOTP code', () => {
  expect(isTotpCode('123456')).toBe(true)
  expect(isTotpCode('12345')).toBe(false)
  expect(isTotpCode('1234567')).toBe(false)
  expect(isTotpCode('12345a')).toBe(false)
  expect(isTotpCode(123456)).toBe(false)
})

test('writes a typed recovery code in its canonical form', () => {
  expect(normalizeRecoveryCode('k7qmx4tprd')).toBe('K7QMX-4TPRD')
  expect(normalizeRecoveryCode(' K7QMX - 4TPRD ')).toBe('K7QMX-4TPRD')
})

test('leaves a recovery code of another length without a dash', () => {
  expect(normalizeRecoveryCode('abc')).toBe('ABC')
})

test('accepts canonical recovery codes without look-alike characters', () => {
  expect(isRecoveryCode('K7QMX-4TPRD')).toBe(true)
  expect(isRecoveryCode('K7QMX4TPRD')).toBe(false)
  expect(isRecoveryCode('K7QMX-4TPR0')).toBe(false)
  expect(isRecoveryCode('K7QMX-4TPRI')).toBe(false)
  expect(isRecoveryCode(null)).toBe(false)
})
