import { expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { useAppLocale } from './useAppLocale'

function appLocaleWith(locale: string) {
  const i18n = testI18n()
  let result: ReturnType<typeof useAppLocale> | undefined
  const Host = defineComponent({
    setup() {
      result = useAppLocale()
      return () => h('div')
    },
  })
  mount(Host, { global: { plugins: [i18n] } })
  ;(i18n.global.locale as { value: string }).value = locale
  return result
}

test('gives the interface language', () => {
  expect(appLocaleWith('fr')?.value).toBe('fr')
  expect(appLocaleWith('en')?.value).toBe('en')
})

test('falls back to the default language for an unknown one', () => {
  expect(appLocaleWith('de')?.value).toBe('en')
})
