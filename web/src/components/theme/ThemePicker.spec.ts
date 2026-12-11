import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { themeFamilies } from '@calepin/shared/brand'
import { testI18n } from '@/test/i18n'
import { themeFamilyStorageKey, themeStorageKey } from '@/helpers/theme'
import { resetTheme, useTheme } from '@/composables/useTheme'
import ThemePicker from './ThemePicker.vue'

beforeEach(() => localStorage.clear())
afterEach(() => {
  resetTheme()
  vi.unstubAllGlobals()
})

function mountPicker() {
  return mount(ThemePicker, { global: { plugins: [testI18n()] } })
}

const previewThemes = (wrapper: ReturnType<typeof mountPicker>, testId: string) =>
  wrapper
    .get(`[data-testid="${testId}"]`)
    .findAll('[data-testid="theme-preview"]')
    .map((preview) => preview.attributes('data-theme'))

test('names two radio groups: the color theme, then light or dark', () => {
  const wrapper = mountPicker()

  expect(wrapper.findAll('legend').map((legend) => legend.text())).toEqual(['Color theme', 'Light or dark'])
  const groups = wrapper.findAll('fieldset').map((group) => group.findAll('input[type="radio"]'))
  expect(groups.map((radios) => radios.length)).toEqual([themeFamilies.length, 3])
  // One name per group: the arrow keys move inside a group only.
  const names = groups.map((radios) => new Set(radios.map((radio) => radio.attributes('name'))))
  expect(names.map((set) => set.size)).toEqual([1, 1])
  expect([...(names[0] ?? [])]).not.toEqual([...(names[1] ?? [])])
})

test('lists every color theme under its name, Calepin first', () => {
  const wrapper = mountPicker()

  const labels = wrapper.findAll('fieldset')[0]?.findAll('label') ?? []
  expect(labels.map((label) => label.findAll('span').at(-1)?.text())).toEqual([
    'Calepin',
    'Graphite',
    'Nord',
    'Solarized',
    'Catppuccin',
    'Gruvbox',
  ])
})

test('draws each color theme with its own tokens, in the appearance shown', () => {
  const wrapper = mountPicker()

  expect(previewThemes(wrapper, 'theme-card-calepin')).toEqual(['light'])
  expect(previewThemes(wrapper, 'theme-card-nord')).toEqual(['nord-light'])
  expect(previewThemes(wrapper, 'theme-card-gruvbox')).toEqual(['gruvbox-light'])
})

test('draws the color themes dark when the app is dark', () => {
  localStorage.setItem(themeStorageKey, JSON.stringify('dark'))

  const wrapper = mountPicker()

  expect(previewThemes(wrapper, 'theme-card-calepin')).toEqual(['dark'])
  expect(previewThemes(wrapper, 'theme-card-solarized')).toEqual(['solarized-dark'])
})

test('splits the "Match system" card between light and dark, in the chosen color theme', () => {
  localStorage.setItem(themeFamilyStorageKey, JSON.stringify('catppuccin'))

  const wrapper = mountPicker()

  expect(previewThemes(wrapper, 'theme-mode-system')).toEqual(['catppuccin-light', 'catppuccin-dark'])
  expect(previewThemes(wrapper, 'theme-mode-light')).toEqual(['catppuccin-light'])
  expect(previewThemes(wrapper, 'theme-mode-dark')).toEqual(['catppuccin-dark'])
})

test('checks Calepin and the system by default, each with a check mark', () => {
  const wrapper = mountPicker()

  const checked = wrapper.findAll<HTMLInputElement>('input:checked')
  expect(checked.map((input) => input.element.value)).toEqual(['calepin', 'system'])
  expect(wrapper.get('[data-testid="theme-card-calepin"]').find('svg').exists()).toBe(true)
  expect(wrapper.get('[data-testid="theme-card-nord"]').find('svg').exists()).toBe(false)
  expect(wrapper.get('[data-testid="theme-mode-system"]').find('svg').exists()).toBe(true)
})

test('applies a color theme as soon as its card is picked and keeps it on the device', async () => {
  const wrapper = mountPicker()

  await wrapper.get('input[value="nord"]').setValue(true)

  expect(useTheme().family.value).toBe('nord')
  expect(document.documentElement.dataset.theme).toBe('nord-light')
  expect(localStorage.getItem(themeFamilyStorageKey)).toBe('"nord"')
  expect(wrapper.get('[data-testid="theme-card-nord"]').find('svg').exists()).toBe(true)
  expect(wrapper.get('[data-testid="theme-card-calepin"]').find('svg').exists()).toBe(false)
  expect(previewThemes(wrapper, 'theme-mode-system')).toEqual(['nord-light', 'nord-dark'])
})

test('applies light or dark as soon as its card is picked', async () => {
  const wrapper = mountPicker()

  await wrapper.get('input[value="dark"]').setValue(true)

  expect(useTheme().preference.value).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(previewThemes(wrapper, 'theme-card-graphite')).toEqual(['graphite-dark'])
})

test('reflects a theme changed elsewhere (command palette)', async () => {
  const wrapper = mountPicker()

  useTheme().toggleFamily()
  await wrapper.vm.$nextTick()

  expect(wrapper.get<HTMLInputElement>('input[value="graphite"]').element.checked).toBe(true)
})
