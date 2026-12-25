<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useAttachmentsStore } from '@/stores/attachments'
import BaseButton from '@/components/base/BaseButton.vue'
import SyncIssues from './SyncIssues.vue'

/**
 * Images the server refused, kept on this device only (issue #71): a button
 * with their count opens the list (file and note) and a way to send them again.
 */
interface Props {
  /** See `SyncIssues`. */
  inline?: boolean
}

const props = withDefaults(defineProps<Props>(), { inline: false })
const { t } = useI18n()
const attachments = useAttachmentsStore()
/** The images are about to be queued again: this component goes away, with the focus it holds. */
const emit = defineEmits<{ retry: [] }>()

function retry(): void {
  emit('retry')
  void attachments.retryFailed()
}
</script>

<template>
  <SyncIssues
    v-if="attachments.failedUploads.length > 0"
    :inline="props.inline"
    :label="t('sync.uploads.failed', attachments.failedUploads.length)"
    data-testid="failed-uploads"
  >
    <p class="text-cocoa-soft">{{ t('sync.uploads.explanation') }}</p>
    <!-- Focusable: a long list scrolls, with the keyboard too. -->
    <ul
      class="flex max-h-60 flex-col gap-1 overflow-y-auto"
      tabindex="0"
      :aria-label="t('sync.uploads.failed', attachments.failedUploads.length)"
    >
      <li
        v-for="item in attachments.failedUploads"
        :key="item.id"
        class="wrap-anywhere"
        data-testid="failed-upload"
      >
        <span class="font-semibold">{{ item.filename }}</span>
        {{ t('sync.uploads.inNote', { note: item.noteTitle || t('notes.list.untitled') }) }}
      </li>
    </ul>
    <BaseButton variant="secondary" @click="retry">{{ t('sync.uploads.retry') }}</BaseButton>
  </SyncIssues>
</template>
