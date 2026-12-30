<script setup lang="ts">
import { computed, defineAsyncComponent, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { isDesktop } from '@/api/server_url'
import { loadWithRetry } from '@/helpers/load_with_retry'
import { mainContentId } from '@/helpers/skip_link'
import {
  availableSettingsTabs,
  DEFAULT_SETTINGS_TAB,
  isSettingsTab,
  type SettingsTab,
} from '@/helpers/settings_tabs'
import AppPageHeader from '@/components/app/AppPageHeader.vue'
import SettingsTabNav from '@/components/settings/SettingsTabNav.vue'

/**
 * Settings, one tab per topic (issue #235), each at its own address
 * (`/settings/:tab`). Rendered inside the signed-in layout: the library and
 * sync keep running.
 */
const { t } = useI18n()
const route = useRoute()

const tabs = availableSettingsTabs(isDesktop())

/** Each tab loads with its first visit; the PWA precaches them all for offline use. */
const panels: Record<SettingsTab, Component> = {
  account: defineAsyncComponent(() =>
    loadWithRetry(() => import('@/components/settings/tabs/AccountTab.vue'))
  ),
  appearance: defineAsyncComponent(() =>
    loadWithRetry(() => import('@/components/settings/tabs/AppearanceTab.vue'))
  ),
  notes: defineAsyncComponent(() => loadWithRetry(() => import('@/components/settings/tabs/NotesTab.vue'))),
  shortcuts: defineAsyncComponent(() =>
    loadWithRetry(() => import('@/components/settings/tabs/ShortcutsTab.vue'))
  ),
  ai: defineAsyncComponent(() => loadWithRetry(() => import('@/components/settings/tabs/AiTab.vue'))),
  advanced: defineAsyncComponent(() =>
    loadWithRetry(() => import('@/components/settings/tabs/AdvancedTab.vue'))
  ),
  about: defineAsyncComponent(() => loadWithRetry(() => import('@/components/settings/tabs/AboutTab.vue'))),
}

/** The router only lets valid tabs through; the default covers a bare test route. */
const current = computed<SettingsTab>(() =>
  isSettingsTab(route.params.tab) ? route.params.tab : DEFAULT_SETTINGS_TAB
)
</script>

<template>
  <!-- `relative`: keeps the visually hidden texts (absolute) inside this scroller, not stretching the window. -->
  <main
    :id="mainContentId"
    tabindex="-1"
    class="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2 md:scroll-pt-14 md:pointer-coarse:scroll-pt-18"
    data-testid="settings-page"
  >
    <AppPageHeader :title="t('settings.title')" :back-label="t('settings.backToNotes')" />
    <div class="flex max-w-5xl flex-col gap-3 md:flex-row md:items-start md:gap-6">
      <SettingsTabNav :tabs="tabs" :current="current" />
      <div class="flex min-w-0 max-w-3xl flex-1 flex-col gap-3" :data-testid="`settings-panel-${current}`">
        <!-- Kept alive: what was typed in a tab survives a visit to another one. -->
        <KeepAlive>
          <component :is="panels[current]" />
        </KeepAlive>
      </div>
    </div>
  </main>
</template>
