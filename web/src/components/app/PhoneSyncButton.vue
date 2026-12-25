<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'
import { syncStateIcons } from '@/helpers/sync_icons'
import { useSyncAnnouncement } from '@/composables/useSyncAnnouncement'
import { useAttachmentsStore } from '@/stores/attachments'
import { useSyncStore } from '@/stores/sync'
import BasePopover from '@/components/base/BasePopover.vue'
import SyncIndicator from './SyncIndicator.vue'

/**
 * Sync status in the phone's header (issue #56): the state as an icon,
 * which opens the full indicator. A warning mark tells, panel closed, that
 * conflicts, unsynced items or refused images wait. The troubles are
 * announced from here, so the panel's own live region stays silent.
 */
const { t } = useI18n()
const sync = useSyncStore()
const attachments = useAttachmentsStore()
const popover = ref<InstanceType<typeof BasePopover> | null>(null)

const stateLabel = computed(() => t(`sync.indicator.${sync.state}`, sync.pendingCount))
const uploadsText = computed(() =>
  attachments.failedUploads.length > 0 ? t('sync.uploads.failed', attachments.failedUploads.length) : ''
)
const announcement = useSyncAnnouncement(toRef(sync, 'state'), stateLabel, uploadsText)
const needsAttention = computed(
  () => sync.conflictCount > 0 || sync.failures.length > 0 || attachments.failedUploads.length > 0
)
const label = computed(() =>
  [
    t('sync.indicator.button', { state: stateLabel.value }),
    ...(sync.conflictCount > 0 ? [t('sync.indicator.conflicts', sync.conflictCount)] : []),
    ...(sync.failures.length > 0 ? [t('sync.failures.count', sync.failures.length)] : []),
    ...(uploadsText.value ? [uploadsText.value] : []),
  ].join(', ')
)
</script>

<template>
  <div data-testid="phone-sync">
    <BasePopover ref="popover" :label="label" anchor="container">
      <template #icon>
        <span class="relative">
          <component
            :is="syncStateIcons[sync.state]"
            class="size-5"
            :class="{ 'text-coral-deep': sync.state === 'error', 'motion-safe:animate-pulse': sync.syncing }"
            aria-hidden="true"
          />
          <TriangleAlert
            v-if="needsAttention"
            class="absolute -top-1.5 -right-2 size-3.5 rounded-pill bg-cream text-coral-deep"
            aria-hidden="true"
            data-testid="phone-sync-attention"
          />
        </span>
      </template>
      <SyncIndicator silent @leave="popover?.close()" />
    </BasePopover>
    <span role="status" aria-live="polite" class="sr-only" data-testid="sync-announcement">{{
      announcement
    }}</span>
  </div>
</template>
