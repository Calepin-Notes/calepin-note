<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CloudCheck, RefreshCw, X } from 'lucide-vue-next'
import { useAppUpdate } from '@/composables/useAppUpdate'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * App-wide notices of the service worker, in the `NoticeStack`: a new version waits (the user
 * chooses when to reload), another tab moved to it, a file of the app is
 * missing, or the app was just cached for offline use.
 * The live region is always in the DOM so screen readers announce changes.
 */
interface Props {
  /** The startup screen is on: it says itself that the first page could not load. */
  starting?: boolean
}

const props = withDefaults(defineProps<Props>(), { starting: false })
const { t } = useI18n()
const {
  needRefresh,
  offlineReady,
  updatedElsewhere,
  partMissing,
  reloading,
  failed,
  reload,
  dismissOfflineReady,
} = useAppUpdate()

const update = computed(() => {
  if (updatedElsewhere.value) return t('pwa.update.elsewhere')
  if (partMissing.value && !props.starting) return t('pwa.update.missing')
  return needRefresh.value ? t('pwa.update.available') : null
})
</script>

<template>
  <div role="status" aria-live="polite" class="flex max-w-full justify-center" data-testid="app-update">
    <div
      v-if="update"
      class="pointer-events-auto flex flex-wrap items-center gap-3 rounded-card border border-line bg-surface-muted py-1.5 pr-1.5 pl-3 text-sm text-ink shadow-float"
    >
      <RefreshCw class="size-4 shrink-0 text-accent-strong" aria-hidden="true" />
      <span class="font-semibold">{{ update }}</span>
      <BaseButton :loading="reloading" @click="reload()">
        {{ reloading ? t('pwa.update.reloading') : t('pwa.update.reload') }}
      </BaseButton>
      <span v-if="failed" class="basis-full font-semibold text-danger" data-testid="app-update-error">
        {{ t('pwa.update.failed') }}
      </span>
    </div>
    <div
      v-else-if="offlineReady"
      class="pointer-events-auto flex items-center gap-2 rounded-card border border-line bg-page py-1 pr-1 pl-3 text-sm text-ink shadow-float"
    >
      <CloudCheck class="size-4 shrink-0 text-ink-soft" aria-hidden="true" />
      <span>{{ t('pwa.offlineReady.message') }}</span>
      <BaseIconButton :label="t('pwa.offlineReady.dismiss')" @click="dismissOfflineReady()">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
  </div>
</template>
