<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { isDesktop } from '@/api/server_url'
import { mainContentId } from '@/helpers/skip_link'
import { availableSettingsTabs, DEFAULT_SETTINGS_TAB, isSettingsTab, type SettingsTab } from '@/helpers/settings_tabs'
import BaseButton from '@/components/base/BaseButton.vue'
import SettingsTabNav from '@/components/settings/SettingsTabNav.vue'
import AboutTab from '@/components/settings/tabs/AboutTab.vue'
import AccountTab from '@/components/settings/tabs/AccountTab.vue'
import AdvancedTab from '@/components/settings/tabs/AdvancedTab.vue'
import AiTab from '@/components/settings/tabs/AiTab.vue'
import AppearanceTab from '@/components/settings/tabs/AppearanceTab.vue'
import NotesTab from '@/components/settings/tabs/NotesTab.vue'
import ShortcutsTab from '@/components/settings/tabs/ShortcutsTab.vue'

/**
 * Settings, one tab per topic (issue #235), each at its own address
 * (`/settings/:tab`). Rendered inside the signed-in layout: the library and
 * sync keep running.
 */
const { t } = useI18n()
const route = useRoute()

const tabs = availableSettingsTabs(isDesktop())

const panels: Record<SettingsTab, Component> = {
  account: AccountTab,
  appearance: AppearanceTab,
  notes: NotesTab,
  shortcuts: ShortcutsTab,
  ai: AiTab,
  advanced: AdvancedTab,
  about: AboutTab,
}

/** The router only lets valid tabs through; the default covers a bare test route. */
const current = computed<SettingsTab>(() =>
  isSettingsTab(route.params.tab) ? route.params.tab : DEFAULT_SETTINGS_TAB
)
</script>

<template>
  <main
    :id="mainContentId"
    tabindex="-1"
    class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2"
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
        <component :is="panels[current]" />
      </div>
    </div>
  </main>
</template>
