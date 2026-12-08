import { expect, test } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { formatDate } from '@calepin/shared'
import { testI18n } from '@/test/i18n'
import { useDateFormat } from './useDateFormat'

test('formats with the app locale', () => {
  const i18n = testI18n()
  i18n.global.locale.value = 'fr'
  const Probe = defineComponent({
    setup() {
      const { format } = useDateFormat()
      return () => h('span', format('2026-03-04T10:00:00.000Z'))
    },
  })
  const wrapper = mount(Probe, { global: { plugins: [i18n] } })
  expect(wrapper.text()).toBe(formatDate('2026-03-04T10:00:00.000Z', 'fr'))
})
