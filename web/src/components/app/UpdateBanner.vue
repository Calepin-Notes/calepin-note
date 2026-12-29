<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CloudCheck, RefreshCw, X } from 'lucide-vue-next'
import { useAppUpdate } from '@/composables/useAppUpdate'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * App-wide notices of the service worker: a new version waits (the user
 * chooses when to reload), or the app was just cached for offline use.
 * The live region is always in the DOM so screen readers announce changes.
 */
const { t } = useI18n()
const { needRefresh, offlineReady, reloading, failed, reload, dismissOfflineReady } = useAppUpdate()
</script>

<template>
  <div
    role="status"
    aria-live="polite"
    class="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center"
    data-testid="app-update"
  >
    <div
      v-if="needRefresh"
      class="pointer-events-auto flex flex-wrap items-center gap-3 rounded-card border border-outline bg-butter py-1.5 pr-1.5 pl-3 text-ui text-cocoa shadow-float"
    >
      <RefreshCw class="size-4 shrink-0 text-coral-deep" aria-hidden="true" />
      <span class="font-semibold">{{ t('pwa.update.available') }}</span>
      <BaseButton :loading="reloading" @click="reload()">
        {{ reloading ? t('pwa.update.reloading') : t('pwa.update.reload') }}
      </BaseButton>
      <span v-if="failed" class="basis-full font-semibold text-danger" data-testid="app-update-error">
        {{ t('pwa.update.failed') }}
      </span>
    </div>
    <div
      v-else-if="offlineReady"
      class="pointer-events-auto flex items-center gap-2 rounded-card border border-outline bg-cream py-1 pr-1 pl-3 text-ui text-cocoa shadow-float"
    >
      <CloudCheck class="size-4 shrink-0 text-cocoa-soft" aria-hidden="true" />
      <span>{{ t('pwa.offlineReady.message') }}</span>
      <BaseIconButton :label="t('pwa.offlineReady.dismiss')" @click="dismissOfflineReady()">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
  </div>
</template>
