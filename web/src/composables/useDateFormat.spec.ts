import { expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { formatDate, formatRelativeDate } from '@calepin/shared'
import { testI18n } from '@/test/i18n'
import { useDateFormat } from './useDateFormat'

/** Text produced by the composable in a French app. */
function frenchText(read: (dates: ReturnType<typeof useDateFormat>) => string): string {
  const i18n = testI18n()
  i18n.global.locale.value = 'fr'
  const Probe = defineComponent({
    setup() {
      const dates = useDateFormat()
      return () => h('span', read(dates))
    },
  })
  return mount(Probe, { global: { plugins: [i18n] } }).text()
}

test('formats with the app locale', () => {
  const text = frenchText(({ format }) => format('2026-03-04T10:00:00.000Z'))

  expect(text).toBe(formatDate('2026-03-04T10:00:00.000Z', 'fr'))
})

test('formats a relative date with the app locale', () => {
  const now = Date.parse('2026-03-04T10:05:00.000Z')

  const text = frenchText(({ relative }) => relative('2026-03-04T10:00:00.000Z', now))

  expect(text).toBe(formatRelativeDate('2026-03-04T10:00:00.000Z', 'fr', now))
  expect(text).toContain('il y a 5')
})
