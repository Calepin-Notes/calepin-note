<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useAttachmentsStore } from '@/stores/attachments'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/** Why an image could not be added to the note (not an image, unreadable, too large…). */
const { t } = useI18n()
const attachments = useAttachmentsStore()
</script>

<template>
  <div v-if="attachments.notice" class="fixed right-4 bottom-4 z-50 max-w-sm" data-testid="attachment-notice">
    <BaseAlert tone="error">
      <div class="flex flex-wrap items-center gap-3">
        <p>
          {{
            t(`editor.image.notice.${attachments.notice.reason}`, { filename: attachments.notice.filename })
          }}
        </p>
        <BaseButton variant="secondary" @click="attachments.dismissNotice()">
          {{ t('editor.image.notice.dismiss') }}
        </BaseButton>
      </div>
    </BaseAlert>
  </div>
</template>
