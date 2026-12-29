<script setup lang="ts">
import { computed, toRef, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { RefreshCw, TriangleAlert } from 'lucide-vue-next'
import { formatIsoDay } from '@calepin/shared'
import { syncStateIcons } from '@/helpers/sync_icons'
import { useDateFormat } from '@/composables/useDateFormat'
import { useMinuteClock } from '@/composables/useMinuteClock'
import { useSyncAnnouncement } from '@/composables/useSyncAnnouncement'
import { useAttachmentsStore } from '@/stores/attachments'
import { useLayoutStore } from '@/stores/layout'
import { useNavigationStore } from '@/stores/navigation'
import { useSyncStore } from '@/stores/sync'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import FailedUploads from './FailedUploads.vue'
import SyncFailures from './SyncFailures.vue'

/**
 * Sync status (SPEC §6 "Indicateur"): state, last sync, « Synchroniser
 * maintenant », images still to send, entities and images that could not be
 * synced, and the unresolved conflicts of the whole account, which open the
 * list filtered on them (leaving the workspace, so every conflict counted is
 * listed). Only an offline or error state and refused images are announced
 * to screen readers.
 */
interface Props {
  /** Narrow place (the sidebar): the status takes the row, with a short last sync (whole in its tooltip). */
  compact?: boolean
  /** The place that holds it announces the troubles itself (the phone's header). */
  silent?: boolean
}

const props = withDefaults(defineProps<Props>(), { compact: false, silent: false })
/** The user goes elsewhere (the conflicts list): a panel holding the indicator closes. */
const emit = defineEmits<{ leave: [] }>()
const { t } = useI18n()
const { format } = useDateFormat()
const sync = useSyncStore()
const attachments = useAttachmentsStore()
const navigation = useNavigationStore()
const layout = useLayoutStore()
const now = useMinuteClock()

const stateLabel = computed(() => t(`sync.indicator.${sync.state}`, sync.pendingCount))
const uploadsText = computed(() =>
  attachments.failedUploads.length > 0 ? t('sync.uploads.failed', attachments.failedUploads.length) : ''
)
const announcement = useSyncAnnouncement(toRef(sync, 'state'), stateLabel, uploadsText)
const detail = computed(() => {
  if (sync.syncing) return t('sync.indicator.syncing')
  if (attachments.pendingCount > 0) return t('sync.uploads.pending', attachments.pendingCount)
  const last = sync.lastSyncedAt
  return last
    ? t('sync.indicator.lastSynced', { date: format(last, 'dateTime') })
    : t('sync.indicator.neverSynced')
})
/** The time alone on the day of the sync, else the day alone: both fit in the default sidebar. */
const shownDetail = computed(() => {
  const last = sync.lastSyncedAt
  if (!props.compact || !last || sync.syncing || attachments.pendingCount > 0) return detail.value
  const isToday = formatIsoDay(new Date(last)) === formatIsoDay(new Date(now.value))
  return t('sync.indicator.lastSyncedShort', { date: format(last, isToday ? 'time' : 'short') })
})
const conflictsText = computed(() => t('sync.indicator.conflicts', sync.conflictCount))

/** In the sidebar and the phone's panel, a floating list would leave the screen. */
const inlinePanels = computed(() => props.compact || props.silent)
const syncButton = useTemplateRef('syncButton')

/** The retry button goes away with its panel: the focus stays in the indicator. */
function focusSyncButton(): void {
  syncButton.value?.$el.focus()
}

/** Orchestration only: shows every conflict, with the list column open. */
function showConflicts(): void {
  if (navigation.workspaceId) navigation.leaveWorkspace()
  navigation.show({ kind: 'conflicts' })
  if (layout.columns.list.collapsed) layout.toggle('list')
  emit('leave')
}
</script>

<template>
  <div
    role="group"
    :aria-label="t('sync.indicator.label')"
    class="flex flex-wrap items-center gap-1"
    data-testid="sync-indicator"
    data-tour="sync"
  >
    <div
      class="flex items-center gap-2 rounded-control bg-surface-muted py-0.5 text-xs"
      :class="[props.compact ? 'px-1.5' : 'px-2', { 'min-w-0 flex-1': props.compact || props.silent }]"
    >
      <component
        :is="syncStateIcons[sync.state]"
        class="size-4 shrink-0"
        :class="sync.state === 'error' ? 'text-danger' : 'text-ink-soft'"
        aria-hidden="true"
      />
      <span class="flex min-w-0 flex-col leading-tight">
        <span class="font-semibold" :class="{ truncate: props.compact }" data-testid="sync-state">{{
          stateLabel
        }}</span>
        <span
          class="font-mono text-xs text-ink-soft"
          :class="{ truncate: props.compact }"
          :title="props.compact ? detail : undefined"
          >{{ shownDetail }}</span
        >
      </span>
      <span
        v-if="!props.silent"
        role="status"
        aria-live="polite"
        class="sr-only"
        data-testid="sync-announcement"
        >{{ announcement }}</span
      >
    </div>
    <BaseIconButton
      ref="syncButton"
      :label="t('sync.indicator.syncNow')"
      :aria-busy="sync.syncing"
      @click="sync.syncNow()"
    >
      <RefreshCw class="size-4" :class="{ 'motion-safe:animate-spin': sync.syncing }" aria-hidden="true" />
    </BaseIconButton>
    <SyncFailures :inline="inlinePanels" />
    <FailedUploads :inline="inlinePanels" @retry="focusSyncButton" />
    <button
      v-if="sync.conflictCount > 0"
      type="button"
      class="inline-flex min-h-7 pointer-coarse:min-h-11 items-center gap-2 rounded-control bg-warning-tint px-3 text-ui font-semibold text-ink transition-colors hover:bg-warning/25"
      :aria-label="t('sync.indicator.showConflicts', { conflicts: conflictsText })"
      data-testid="sync-conflicts"
      @click="showConflicts"
    >
      <TriangleAlert class="size-4 text-warning" aria-hidden="true" />
      {{ conflictsText }}
    </button>
  </div>
</template>
