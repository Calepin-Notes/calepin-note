import { expect, test } from 'vitest'
import { ApiError } from '@/api/errors'
import { useFormSubmit } from './useFormSubmit'

test('reports success and resets errors', async () => {
  const form = useFormSubmit()
  expect(await form.submit(async () => {})).toBe(true)
  expect(form.errorKey.value).toBeNull()
  expect(form.pending.value).toBe(false)
})

test('exposes field errors from validation', async () => {
  const form = useFormSubmit()
  await form.submit(async () => {
    throw new ApiError(422, 'E_VALIDATION_ERROR', { email: { rule: 'email', message: 'x' } })
  })
  expect(form.fieldErrors.value.email?.rule).toBe('email')
  expect(form.errorKey.value).toBeNull()
})

test('exposes a translated message key for domain errors', async () => {
  const form = useFormSubmit()
  const ok = await form.submit(async () => {
    throw new ApiError(400, 'E_INVALID_CREDENTIALS')
  })
  expect(ok).toBe(false)
  expect(form.errorKey.value).toBe('common.errors.E_INVALID_CREDENTIALS')
})
