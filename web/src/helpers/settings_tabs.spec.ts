import { expect, test } from 'vitest'
import {
  availableSettingsTabs,
  DEFAULT_SETTINGS_TAB,
  isSettingsTab,
  SETTINGS_TABS,
  settingsRoute,
  settingsTabForHash,
} from './settings_tabs'

test('isSettingsTab accepts every known tab', () => {
  expect(SETTINGS_TABS.every((tab) => isSettingsTab(tab))).toBe(true)
})

test('isSettingsTab refuses an unknown value', () => {
  expect([undefined, '', 'billing', 3].some((value) => isSettingsTab(value))).toBe(false)
})

test('the desktop app shows every tab', () => {
  expect(availableSettingsTabs(true)).toEqual([...SETTINGS_TABS])
})

test('the web app hides the desktop-only advanced tab', () => {
  expect(availableSettingsTabs(false)).toEqual(['account', 'appearance', 'notes', 'shortcuts', 'ai', 'about'])
})

test('an old templates anchor leads to the notes tab', () => {
  expect(settingsTabForHash('#templates')).toBe('notes')
})

test('an old shortcuts anchor leads to the shortcuts tab', () => {
  expect(settingsTabForHash('#shortcuts')).toBe('shortcuts')
})

test('no or an unknown anchor leads to the default tab', () => {
  expect([settingsTabForHash(''), settingsTabForHash('#nope')]).toEqual([DEFAULT_SETTINGS_TAB, DEFAULT_SETTINGS_TAB])
})

test('settingsRoute names the tab and adds the anchor when given', () => {
  expect([settingsRoute('ai'), settingsRoute('notes', 'templates')]).toEqual([
    { name: 'settings', params: { tab: 'ai' } },
    { name: 'settings', params: { tab: 'notes' }, hash: '#templates' },
  ])
})
