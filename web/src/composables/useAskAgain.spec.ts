import { expect, test, vi } from 'vitest'
import { ref } from 'vue'
import type { FieldError } from '@/api/errors'
import { useAskAgain, type AskableField } from './useAskAgain'

function setUp() {
  const email = ref<AskableField | null>({ askAgain: vi.fn() })
  const password = ref<AskableField | null>({ askAgain: vi.fn() })
  const errorKey = ref<string | null>(null)
  const fieldErrors = ref<Record<string, FieldError>>({})
  const askAgain = useAskAgain(
    { errorKey, fieldErrors },
    { fields: { email, password }, codes: { E_EMAIL_TAKEN: 'email' }, otherwise: 'password' }
  )
  return { email, password, errorKey, fieldErrors, askAgain }
}
const refusal = { rule: 'required', message: 'x' }

test('asks for the first field the server refused', () => {
  const { email, password, fieldErrors, askAgain } = setUp()
  fieldErrors.value = { password: refusal, email: refusal }

  askAgain()

  expect(email.value?.askAgain).toHaveBeenCalledOnce()
  expect(password.value?.askAgain).not.toHaveBeenCalled()
})

test('asks for the field an error code is about', () => {
  const { email, errorKey, askAgain } = setUp()
  errorKey.value = 'common.errors.E_EMAIL_TAKEN'

  askAgain()

  expect(email.value?.askAgain).toHaveBeenCalledOnce()
})

test('asks for the default field after any other error', () => {
  const { password, errorKey, askAgain } = setUp()
  errorKey.value = 'common.errors.network'

  askAgain()

  expect(password.value?.askAgain).toHaveBeenCalledOnce()
})

test('asks for a field on screen when the one to correct is not', () => {
  const { email, password, askAgain } = setUp()
  password.value = null

  askAgain()

  expect(email.value?.askAgain).toHaveBeenCalledOnce()
  email.value = null
  expect(askAgain).not.toThrow()
})
