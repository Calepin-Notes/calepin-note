import type { Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FieldError } from '@/api/errors'
import { fieldErrorMessage } from '@/helpers/field_errors'

/**
 * Returns a function giving the translated server error of a field.
 */
export function useFieldErrors(fieldErrors: Ref<Record<string, FieldError>>) {
  const { t } = useI18n()
  return (field: string): string | null => {
    const message = fieldErrorMessage(fieldErrors.value[field])
    return message ? t(message.key, message.params) : null
  }
}
