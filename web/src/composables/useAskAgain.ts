import type { Ref } from 'vue'
import type { useFormSubmit } from './useFormSubmit'

/** A field that takes the focus back, its text selected (`BaseTextField`, `TwoFactorCodeField`). */
export interface AskableField {
  askAgain: () => void
}

interface Options<Name extends string> {
  /** Template refs, named like the fields of the request, in the order of the form. */
  fields: Record<Name, Readonly<Ref<AskableField | null>>>
  /** Field each error code is about, for the errors that name none. */
  codes?: Record<string, NoInfer<Name>>
  /** Field for every other error. */
  otherwise: NoInfer<Name>
}

/**
 * What a form does after a refusal: the focus goes to the field to correct,
 * its text selected, so that typing replaces it. Needed since the button
 * used is disabled while the request is away, which drops the focus.
 * Returns the function to call once `submit()` answered `false`.
 */
export function useAskAgain<Name extends string>(
  { errorKey, fieldErrors }: Pick<ReturnType<typeof useFormSubmit>, 'errorKey' | 'fieldErrors'>,
  { fields, codes = {}, otherwise }: Options<Name>
) {
  const names = Object.keys(fields) as Name[]

  return function askAgain(): void {
    const code = errorKey.value?.split('.').at(-1) ?? ''
    const name = names.find((field) => field in fieldErrors.value) ?? codes[code] ?? otherwise
    // The field may not be on screen (no code without two-factor authentication).
    const field = fields[name].value ?? names.map((other) => fields[other].value).find(Boolean)
    field?.askAgain()
  }
}
