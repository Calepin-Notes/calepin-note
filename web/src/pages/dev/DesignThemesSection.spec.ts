import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { themeNames } from '@calepin/shared/brand'
import { testI18n } from '@/test/i18n'
import DesignThemesSection from './DesignThemesSection.vue'
import { designSampleNames } from './design_samples'

const mountSection = () =>
  mount(DesignThemesSection, {
    global: { plugins: [testI18n(), createPinia()], stubs: { RouterLink: true } },
  })

test('lays the same components out in every theme', () => {
  const panels = mountSection().findAll('li[data-theme]')

  expect(panels.map((panel) => panel.attributes('data-theme'))).toEqual([...themeNames])
  expect(new Set(panels.map((panel) => panel.findAll('button').length)).size).toBe(1)
})

test.each(designSampleNames)('shows the %s family, with every text translated', async (name) => {
  const wrapper = mountSection()

  await wrapper.get(`input[type="radio"][value="${name}"]`).setValue()

  const panel = wrapper.get('li[data-theme="nord-dark"]')
  expect(panel.element.children[1]?.children.length).toBeGreaterThan(1)
  expect(wrapper.text()).not.toContain('design.')
})
