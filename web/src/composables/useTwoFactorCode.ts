import { computed, ref } from 'vue'
import { malformedCodeKey, twoFactorCodeInput, type TwoFactorCodeMode } from '@/helpers/two_factor'

/**
 * What is typed in a two-factor code field: a code of the authenticator
 * app or, when the user asks, a recovery code. `input` is the body to send,
 * `null` while what is typed cannot be a code.
 */
export function useTwoFactorCode() {
  const mode = ref<TwoFactorCodeMode>('code')
  const text = ref('')
  const input = computed(() => twoFactorCodeInput(mode.value, text.value))
  const malformedKey = computed(() => malformedCodeKey(mode.value))

  function reset(): void {
    mode.value = 'code'
    text.value = ''
  }

  return { mode, text, input, malformedKey, reset }
}
