import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import TemplateSyntaxHelp from './TemplateSyntaxHelp.vue'

function mountHelp(locale: 'en' | 'fr' = 'en') {
  const i18n = testI18n()
  i18n.global.locale.value = locale
  return mount(TemplateSyntaxHelp, { global: { plugins: [i18n] } })
}

test('is folded by default under its title', () => {
  const wrapper = mountHelp()

  expect(wrapper.get('details').attributes('open')).toBeUndefined()
  expect(wrapper.get('summary').text()).toBe('Template syntax')
})

test('lists every front matter key and placeholder with a description', () => {
  const wrapper = mountHelp()
  const terms = wrapper.findAll('dt').map((term) => term.text())

  expect(terms).toEqual([
    'title',
    'tags',
    'notebook',
    'status',
    '{{date}}',
    '{{time}}',
    '{{datetime}}',
    '{{date:YYYY-MM-DD}}',
    '{{title}}',
    '\\{{date}}',
  ])
  expect(wrapper.findAll('dd').every((description) => description.text() !== '')).toBe(true)
  expect(wrapper.get('code').text()).toBe('<!-- agent: … -->')
})

test('shows an example template in the app language', () => {
  const example = mountHelp('fr').get('pre').text()

  expect(example.startsWith('---\ntitle: ')).toBe(true)
  expect(example).toContain('{{date}}')
  expect(example).toContain('<!-- agent:')
  expect(mountHelp('en').get('pre').text()).not.toBe(example)
})
