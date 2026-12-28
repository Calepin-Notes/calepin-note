<script setup lang="ts">
import { computed, defineAsyncComponent, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { isDesktop } from '@/api/server_url'
import { mainContentId } from '@/helpers/skip_link'
import { availableSettingsTabs, DEFAULT_SETTINGS_TAB, isSettingsTab, type SettingsTab } from '@/helpers/settings_tabs'
import BaseButton from '@/components/base/BaseButton.vue'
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
  account: defineAsyncComponent(() => import('@/components/settings/tabs/AccountTab.vue')),
  appearance: defineAsyncComponent(() => import('@/components/settings/tabs/AppearanceTab.vue')),
  notes: defineAsyncComponent(() => import('@/components/settings/tabs/NotesTab.vue')),
  shortcuts: defineAsyncComponent(() => import('@/components/settings/tabs/ShortcutsTab.vue')),
  ai: defineAsyncComponent(() => import('@/components/settings/tabs/AiTab.vue')),
  advanced: defineAsyncComponent(() => import('@/components/settings/tabs/AdvancedTab.vue')),
  about: defineAsyncComponent(() => import('@/components/settings/tabs/AboutTab.vue')),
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
    class="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2"
    data-testid="settings-page"
  >
    <div class="flex flex-wrap items-center gap-3">
      <BaseButton variant="secondary" :to="{ name: 'home' }">
        <ArrowLeft class="size-4" aria-hidden="true" />
        {{ t('settings.backToNotes') }}
      </BaseButton>
      <h1 class="font-display text-lg font-semibold text-cocoa">{{ t('settings.title') }}</h1>
    </div>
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
