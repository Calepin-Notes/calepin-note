<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowLeft } from 'lucide-vue-next'
import StorageSection from '@/components/settings/StorageSection.vue'

/**
 * Settings, one section component per topic (later phases add theirs).
 * Rendered inside the signed-in layout: the library and sync keep running.
 */
const { t } = useI18n()
</script>

<template>
  <main class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto" data-testid="settings-page">
    <div class="flex flex-wrap items-center gap-4">
      <RouterLink
        :to="{ name: 'home' }"
        class="inline-flex min-h-11 items-center gap-2 rounded-pill border-2 border-outline bg-white px-5 font-semibold text-cocoa transition-colors hover:bg-butter"
      >
        <ArrowLeft class="size-4" aria-hidden="true" />
        {{ t('settings.backToNotes') }}
      </RouterLink>
      <h1 class="font-display text-2xl font-black text-cocoa">{{ t('settings.title') }}</h1>
    </div>
    <div class="flex max-w-3xl flex-col gap-4">
      <StorageSection />
    </div>
  </main>
</template>
