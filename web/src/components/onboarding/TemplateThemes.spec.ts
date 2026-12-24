import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanUpLibraryTest, mountWithStores } from '@/test/components'
import { startTestLibrary } from '@/test/library'
import { useOnboardingStore } from '@/stores/onboarding'
import { catalogThemes } from '@/templates_catalog/catalog'
import TemplateThemes from './TemplateThemes.vue'

beforeEach(() => startTestLibrary())
afterEach(cleanUpLibraryTest)

test('offers every gallery theme with its templates, none picked', () => {
  const wrapper = mountWithStores(TemplateThemes)
  const boxes = wrapper.findAll('input[type="checkbox"]')

  expect(wrapper.get('legend').text()).toBe('More templates, by theme')
  expect(boxes).toHaveLength(catalogThemes.length)
  expect(wrapper.findAll('input:checked')).toHaveLength(0)
  expect(wrapper.get(`[id="${boxes[1]?.attributes('aria-labelledby')}"]`).text()).toBe('Software development')
  expect(wrapper.get(`[id="${boxes[1]?.attributes('aria-describedby')}"]`).text()).toBe(
    'Bug report, Feature spec, Code review'
  )
})

test('themes are picked and unpicked in the store', async () => {
  const wrapper = mountWithStores(TemplateThemes)
  const onboarding = useOnboardingStore()
  const [work, dev] = wrapper.findAll('input[type="checkbox"]')

  await dev?.setValue(true)
  await work?.setValue(true)
  expect(onboarding.selectedThemes).toEqual(['work', 'dev'])
  await dev?.setValue(false)

  expect(onboarding.selectedThemes).toEqual(['work'])
})
