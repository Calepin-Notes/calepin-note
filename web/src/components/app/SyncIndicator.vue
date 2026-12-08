<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { CloudAlert, CloudCheck, CloudOff, CloudUpload, RefreshCw, TriangleAlert } from 'lucide-vue-next'
import { useDateFormat } from '@/composables/useDateFormat'
import { useLayoutStore } from '@/stores/layout'
import { useNavigationStore } from '@/stores/navigation'
import { useSyncStore, type SyncState } from '@/stores/sync'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * Sync status (SPEC §6 "Indicateur"): state in a polite live region, last
 * sync, « Synchroniser maintenant », and the unresolved conflicts, which
 * open the list filtered on them.
 */
const { t } = useI18n()
const { format } = useDateFormat()
const sync = useSyncStore()
const navigation = useNavigationStore()
const layout = useLayoutStore()

const icons: Record<SyncState, Component> = {
  synced: CloudCheck,
  pending: CloudUpload,
  offline: CloudOff,
  error: CloudAlert,
}

const stateLabel = computed(() => t(`sync.indicator.${sync.state}`, sync.pendingCount))
const detail = computed(() => {
  if (sync.syncing) return t('sync.indicator.syncing')
  const last = sync.lastSyncedAt
  return last
    ? t('sync.indicator.lastSynced', { date: format(last, 'dateTime') })
    : t('sync.indicator.neverSynced')
})

/** Orchestration only: shows the conflicts view, with the list column open. */
function showConflicts(): void {
  navigation.show({ kind: 'conflicts' })
  if (layout.columns.list.collapsed) layout.toggle('list')
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-1" data-testid="sync-indicator">
    <div class="flex items-center gap-2 rounded-pill bg-butter py-1 pr-4 pl-3 text-sm">
      <component
        :is="icons[sync.state]"
        class="size-4 shrink-0"
        :class="sync.state === 'error' ? 'text-coral-deep' : 'text-cocoa-soft'"
        aria-hidden="true"
      />
      <span class="flex flex-col leading-tight">
        <span role="status" aria-live="polite" class="font-semibold" data-testid="sync-state">{{
          stateLabel
        }}</span>
        <span class="font-mono text-xs text-cocoa-soft">{{ detail }}</span>
      </span>
    </div>
    <BaseIconButton :label="t('sync.indicator.syncNow')" :aria-busy="sync.syncing" @click="sync.syncNow()">
      <RefreshCw class="size-4" :class="{ 'motion-safe:animate-spin': sync.syncing }" aria-hidden="true" />
    </BaseIconButton>
    <button
      v-if="sync.conflictCount > 0"
      type="button"
      class="inline-flex min-h-11 items-center gap-2 rounded-pill bg-rose px-4 text-sm font-semibold text-cocoa transition-colors hover:bg-rose/70"
      :aria-label="t('sync.indicator.showConflicts', { n: sync.conflictCount })"
      data-testid="sync-conflicts"
      @click="showConflicts"
    >
      <TriangleAlert class="size-4 text-coral-deep" aria-hidden="true" />
      {{ t('sync.indicator.conflicts', sync.conflictCount) }}
    </button>
  </div>
</template>
