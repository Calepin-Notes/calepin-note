import { afterEach, expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { testI18n } from '@/test/i18n'
import { mainContentId } from '@/helpers/skip_link'
import SkipLink from './SkipLink.vue'

afterEach(() => document.body.replaceChildren())

function mountLink() {
  return mount(SkipLink, { global: { plugins: [testI18n()] }, attachTo: document.body })
}

test('is a hidden link to the main content until focused', () => {
  const wrapper = mountLink()

  const link = wrapper.get('a')
  expect(link.text()).toBe('Skip to content')
  expect(link.attributes('href')).toBe(`#${mainContentId}`)
  expect(link.classes()).toEqual(expect.arrayContaining(['sr-only', 'focus:not-sr-only']))
})

test('moves the focus to the main content when activated', async () => {
  const target = document.createElement('section')
  target.id = mainContentId
  target.tabIndex = -1
  document.body.append(target)
  const wrapper = mountLink()

  await wrapper.get('a').trigger('click')

  expect(document.activeElement).toBe(target)
})
