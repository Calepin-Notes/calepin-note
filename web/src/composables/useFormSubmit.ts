import { ref } from 'vue'
import { ApiError, errorMessageKey, type FieldError } from '@/api/errors'

/**
 * Pending state and error handling shared by every form that calls the API.
 * `errorKey` is an i18n key; `fieldErrors` come from server validation.
 */
export function useFormSubmit() {
  const pending = ref(false)
  const errorKey = ref<string | null>(null)
  const fieldErrors = ref<Record<string, FieldError>>({})

  async function submit(action: () => Promise<void>): Promise<boolean> {
    if (pending.value) {
      return false
    }
    pending.value = true
    errorKey.value = null
    fieldErrors.value = {}
    try {
      await action()
      return true
    } catch (error) {
      const hasFieldErrors = error instanceof ApiError && Object.keys(error.fields).length > 0
      fieldErrors.value = hasFieldErrors ? error.fields : {}
      errorKey.value = hasFieldErrors ? null : errorMessageKey(error)
      return false
    } finally {
      pending.value = false
    }
  }

  return { pending, errorKey, fieldErrors, submit }
}
