import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { nextTick } from 'vue'
import { themeColors, themeFamilies, themeOf } from '@calepin/shared/brand'
import { themeFamilyStorageKey, themeStorageKey } from '@/helpers/theme'
import { resetTheme, useTheme } from './useTheme'

/** A system color scheme the test can change, like the OS setting. */
class FakeSchemeQuery extends EventTarget {
  constructor(public matches: boolean) {
    super()
  }

  change(matches: boolean): void {
    this.matches = matches
    this.dispatchEvent(Object.assign(new Event('change'), { matches }))
  }
}

let system: FakeSchemeQuery

function addThemeMetas(): void {
  document.head.innerHTML = [
    '<meta name="theme-color" content="" media="(prefers-color-scheme: light)">',
    '<meta name="theme-color" content="" media="(prefers-color-scheme: dark)">',
  ].join('')
}

function metaContents(): string[] {
  return [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map(
    (meta) => meta.content
  )
}

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  addThemeMetas()
  system = new FakeSchemeQuery(false)
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => system)
  )
})

afterEach(() => {
  resetTheme()
  vi.unstubAllGlobals()
})

test('follows the system by default and shows light on a light system', () => {
  const { preference, theme } = useTheme()

  expect(preference.value).toBe('system')
  expect(theme.value).toBe('light')
  expect(document.documentElement.dataset.theme).toBe('light')
})

test('shows dark at once on a dark system', () => {
  system.matches = true

  expect(useTheme().theme.value).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('follows a live change of the system scheme', async () => {
  const { theme } = useTheme()

  system.change(true)
  await nextTick()

  expect(theme.value).toBe('dark')
  expect(document.documentElement.dataset.theme).toBe('dark')
})

test('keeps a forced theme when the system changes', async () => {
  const { setPreference, theme } = useTheme()
  setPreference('light')

  system.change(true)
  await nextTick()

  expect(theme.value).toBe('light')
})

test('stores the preference on the device and reads it back', async () => {
  useTheme().setPreference('dark')
  await nextTick()
  resetTheme()

  expect(localStorage.getItem(themeStorageKey)).toBe('"dark"')
  expect(useTheme().theme.value).toBe('dark')
})

test('falls back to the system for a broken stored value', () => {
  localStorage.setItem(themeStorageKey, 'not json')

  expect(useTheme().preference.value).toBe('system')
})

test('toggles to the theme that is not shown', async () => {
  system.matches = true
  const { toggle, preference } = useTheme()

  toggle()
  await nextTick()

  expect(preference.value).toBe('light')
  expect(document.documentElement.dataset.theme).toBe('light')
})

test('tints the browser chrome with the forced theme', async () => {
  useTheme().setPreference('dark')
  await nextTick()

  expect(metaContents()).toEqual([themeColors.dark.theme, themeColors.dark.theme])
})

test('gives each scheme its color in the browser chrome when following the system', () => {
  useTheme()

  expect(metaContents()).toEqual([themeColors.light.theme, themeColors.dark.theme])
})

test('uses the Calepin colors by default', () => {
  expect(useTheme().family.value).toBe('calepin')
})

test('shows the Graphite theme in the scheme of the system', async () => {
  system.matches = true
  const { setFamily, theme } = useTheme()

  setFamily('graphite')
  await nextTick()

  expect(theme.value).toBe('graphite-dark')
  expect(document.documentElement.dataset.theme).toBe('graphite-dark')
})

test('stores the color theme on the device and reads it back', async () => {
  useTheme().setFamily('graphite')
  await nextTick()
  resetTheme()

  expect(localStorage.getItem(themeFamilyStorageKey)).toBe('"graphite"')
  expect(useTheme().theme.value).toBe('graphite-light')
})

test('keeps the color theme when toggling light and dark', async () => {
  const { setFamily, toggle } = useTheme()
  setFamily('graphite')

  toggle()
  await nextTick()

  expect(document.documentElement.dataset.theme).toBe('graphite-dark')
})

test('switches to the next color theme, back to Calepin after the last', async () => {
  const { toggleFamily, family } = useTheme()

  toggleFamily()
  await nextTick()
  expect(family.value).toBe('graphite')
  expect(document.documentElement.dataset.theme).toBe('graphite-light')

  for (const expected of themeFamilies.slice(2)) {
    toggleFamily()
    expect(family.value).toBe(expected)
  }
  toggleFamily()
  await nextTick()
  expect(family.value).toBe('calepin')
  expect(document.documentElement.dataset.theme).toBe('light')
})

test.each(themeFamilies)('shows the %s color theme light and dark', async (chosen) => {
  const { setFamily, setPreference } = useTheme()

  setFamily(chosen)
  setPreference('dark')
  await nextTick()

  expect(document.documentElement.dataset.theme).toBe(themeOf(chosen, 'dark'))
  expect(metaContents()).toEqual([
    themeColors[themeOf(chosen, 'dark')].theme,
    themeColors[themeOf(chosen, 'dark')].theme,
  ])
})

test('tints the browser chrome with the Graphite colors', async () => {
  useTheme().setFamily('graphite')
  await nextTick()

  expect(metaContents()).toEqual([themeColors['graphite-light'].theme, themeColors['graphite-dark'].theme])
})

test('works without matchMedia (light)', () => {
  vi.stubGlobal('matchMedia', undefined)

  expect(useTheme().theme.value).toBe('light')
})

test('stops listening to the system once reset', () => {
  useTheme()
  const removed = vi.spyOn(system, 'removeEventListener')

  resetTheme()

  expect(removed).toHaveBeenCalledWith('change', expect.any(Function))
})
