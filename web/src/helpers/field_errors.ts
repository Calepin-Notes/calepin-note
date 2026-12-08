import { passwordRules } from '@calepin/shared'
import type { FieldError } from '@/api/errors'

export interface TranslatedError {
  key: string
  params: Record<string, number>
}

const ruleParams: Record<string, Record<string, number>> = {
  minLength: { min: passwordRules.minLength },
  maxLength: { max: passwordRules.maxLength },
}

const knownRules = new Set(['required', 'email', 'minLength', 'maxLength'])

/**
 * i18n key and parameters of a server validation error. Server messages are
 * never shown as-is: the interface language may differ.
 */
export function fieldErrorMessage(error: FieldError | undefined): TranslatedError | null {
  if (!error) {
    return null
  }
  const rule = knownRules.has(error.rule) ? error.rule : 'required'
  return { key: `common.validation.${rule}`, params: ruleParams[rule] ?? {} }
}
