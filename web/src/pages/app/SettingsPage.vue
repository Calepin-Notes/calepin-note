<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowLeft } from 'lucide-vue-next'
import { mainContentId } from '@/helpers/skip_link'
import BaseButton from '@/components/base/BaseButton.vue'
import AppearanceSection from '@/components/settings/AppearanceSection.vue'
import AgentsSection from '@/components/settings/agents/AgentsSection.vue'
import ShortcutsSection from '@/components/settings/ShortcutsSection.vue'
import StorageSection from '@/components/settings/StorageSection.vue'
import TemplatesSection from '@/components/templates/TemplatesSection.vue'

/**
 * Settings, one section component per topic (later phases add theirs).
 * Rendered inside the signed-in layout: the library and sync keep running.
 */
const { t } = useI18n()
</script>

<template>
  <main
    :id="mainContentId"
    tabindex="-1"
    class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto"
    data-testid="settings-page"
  >
    <div class="flex flex-wrap items-center gap-4">
      <BaseButton variant="secondary" :to="{ name: 'home' }">
        <ArrowLeft class="size-4" aria-hidden="true" />
        {{ t('settings.backToNotes') }}
      </BaseButton>
      <h1 class="font-display text-2xl font-black text-cocoa">{{ t('settings.title') }}</h1>
    </div>
    <div class="flex max-w-3xl flex-col gap-4">
      <AppearanceSection />
      <StorageSection />
      <TemplatesSection />
      <AgentsSection />
      <ShortcutsSection />
    </div>
  </main>
</template>
