import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { themeNames } from '@calepin/shared/brand'
import { testI18n } from '@/test/i18n'
import ThemePreview from './ThemePreview.vue'

function mountPreview(theme: (typeof themeNames)[number]) {
  return mount(ThemePreview, { props: { theme }, global: { plugins: [testI18n()] } })
}

test.each(themeNames)('scopes the %s theme to the miniature', (theme) => {
  const wrapper = mountPreview(theme)

  expect(wrapper.attributes('data-theme')).toBe(theme)
})

test('samples a heading, bold, italic, inline code, a link and a quote', () => {
  const wrapper = mountPreview('nord-dark')

  expect(wrapper.get('p').text()).toBe('Meeting notes')
  expect(wrapper.get('strong').text()).toBe('Bold')
  expect(wrapper.get('em').text()).toBe('italic')
  expect(wrapper.get('code').text()).toBe('code')
  expect(wrapper.get('.underline').text()).toBe('link')
  expect(wrapper.text()).toContain('A quote to remember')
})

test('is decorative: hidden from assistive technologies, nothing to focus', () => {
  const wrapper = mountPreview('light')

  expect(wrapper.attributes('aria-hidden')).toBe('true')
  expect(wrapper.find('a, button, input').exists()).toBe(false)
})

// `dark:` and the code block colors follow any dark ancestor, not the nearest theme.
test('uses token utilities only: no dark variant, no code block', () => {
  const wrapper = mountPreview('light')

  expect(wrapper.html()).not.toContain('dark:')
  expect(wrapper.find('.code-block').exists()).toBe(false)
})
