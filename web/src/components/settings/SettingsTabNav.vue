<script setup lang="ts">
import type { Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info, Keyboard, NotebookText, Palette, Sparkles, UserRound, Wrench } from 'lucide-vue-next'
import { settingsRoute, type SettingsTab } from '@/helpers/settings_tabs'

interface Props {
  tabs: readonly SettingsTab[]
  current: SettingsTab
}

/**
 * Links between the settings tabs (issue #235): a row that scrolls
 * sideways on a phone, a column beside the content on wider screens.
 * Links rather than an ARIA tab list: each tab is its own address.
 */
const props = defineProps<Props>()
const { t } = useI18n()

const icons: Record<SettingsTab, Component> = {
  account: UserRound,
  appearance: Palette,
  notes: NotebookText,
  shortcuts: Keyboard,
  ai: Sparkles,
  advanced: Wrench,
  about: Info,
}
</script>

<template>
  <nav :aria-label="t('settings.tabs.nav')" class="shrink-0 md:w-48" data-testid="settings-tabs">
    <ul class="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 md:mx-0 md:flex-col md:overflow-visible md:px-0">
      <li v-for="tab in props.tabs" :key="tab" class="shrink-0">
        <RouterLink
          :to="settingsRoute(tab)"
          :aria-current="tab === props.current ? 'page' : undefined"
          class="flex min-h-7 items-center gap-1.5 rounded-control px-2 text-ui whitespace-nowrap text-cocoa transition-colors pointer-coarse:min-h-11"
          :class="tab === props.current ? 'bg-selected font-semibold' : 'hover:bg-selected/50'"
          :data-testid="`settings-tab-${tab}`"
        >
          <component :is="icons[tab]" class="size-4 text-cocoa-soft" aria-hidden="true" />
          {{ t(`settings.tabs.${tab}`) }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
