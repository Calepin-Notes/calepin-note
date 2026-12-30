import { useI18n } from 'vue-i18n'
import { formatBinding, isApplePlatform, spokenKeys } from '@/helpers/key_display'

/**
 * Shortcuts told in the interface's language: in words for screen readers,
 * which skip or misread symbols like ⇧ or ␣, and inside a sentence.
 */
export function useKeyNames() {
  const { t, locale } = useI18n()
  const apple = isApplePlatform(navigator)

  /** « Control Shift D », « G then A ». */
  function spoken(binding: string): string {
    return spokenKeys(binding, apple)
      .map((chord) => chord.map(({ text, name }) => (name ? t(`shortcuts.keys.${name}`) : text)).join(' '))
      .reduce((first, second) => t('shortcuts.keys.then', { first, second }))
  }

  /** « Ctrl+T or Ctrl+Alt+T »; empty without any binding. */
  function listed(bindings: readonly string[]): string {
    const shown = bindings.map((binding) => formatBinding(binding, apple).join(' '))
    return new Intl.ListFormat(locale.value, { type: 'disjunction' }).format(shown)
  }

  return { spoken, listed }
}
