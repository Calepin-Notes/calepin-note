import type { RouteLocationRaw } from 'vue-router'

/**
 * Tabs of the settings page (issue #235), in display order. Each one is a
 * child path of `/settings`, so it can be linked, reloaded and reached with
 * the browser's back button.
 */
export const SETTINGS_TABS = ['account', 'appearance', 'notes', 'shortcuts', 'ai', 'advanced', 'about'] as const

export type SettingsTab = (typeof SETTINGS_TABS)[number]

/** Tab opened by `/settings` alone. */
export const DEFAULT_SETTINGS_TAB: SettingsTab = 'account'

/** Tabs whose every section exists only in the desktop app. */
const DESKTOP_ONLY_TABS: ReadonlySet<SettingsTab> = new Set(['advanced'])

/**
 * Anchors of the single-page settings that came before the tabs
 * (`/settings#templates`): the tab now holding each one.
 */
const ANCHOR_TABS: Readonly<Record<string, SettingsTab>> = {
  templates: 'notes',
  shortcuts: 'shortcuts',
}

export function isSettingsTab(value: unknown): value is SettingsTab {
  return typeof value === 'string' && (SETTINGS_TABS as readonly string[]).includes(value)
}

/** Tabs shown on this platform. */
export function availableSettingsTabs(desktop: boolean): SettingsTab[] {
  return SETTINGS_TABS.filter((tab) => desktop || !DESKTOP_ONLY_TABS.has(tab))
}

/** Tab for an address without a valid tab: the one an old anchor names, else the default. */
export function settingsTabForHash(hash: string): SettingsTab {
  return ANCHOR_TABS[hash.replace(/^#/, '')] ?? DEFAULT_SETTINGS_TAB
}

/** Route to a settings tab, optionally scrolled to a section's anchor. */
export function settingsRoute(tab: SettingsTab, anchor?: string): RouteLocationRaw {
  return { name: 'settings', params: { tab }, ...(anchor ? { hash: `#${anchor}` } : {}) }
}
