import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { i18n } from '@/i18n'
import LocaleSwitcher from './LocaleSwitcher.vue'

test('lists both languages and switches the interface language', async () => {
  i18n.global.locale.value = 'en'
  const wrapper = mount(LocaleSwitcher, { global: { plugins: [i18n] } })
  expect(wrapper.findAll('option').map((option) => option.attributes('value'))).toEqual(['en', 'fr'])

  await wrapper.get('select').setValue('fr')

  expect(i18n.global.locale.value).toBe('fr')
  expect(document.documentElement.lang).toBe('fr')
})

test('labels the list for screen readers', () => {
  i18n.global.locale.value = 'en'
  const wrapper = mount(LocaleSwitcher, { global: { plugins: [i18n] } })

  expect(wrapper.get('label').text()).toBe('Language')
  expect(wrapper.get('label').attributes('for')).toBe(wrapper.get('select').attributes('id'))
})
