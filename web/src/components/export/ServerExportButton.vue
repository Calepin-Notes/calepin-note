<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CloudDownload } from 'lucide-vue-next'
import { useServerExport } from '@/composables/useServerExport'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * Full account export built by the server (SPEC §8.8, §9): notes,
 * attachment files and `account.json`. Shown next to the offline
 * « Exporter tout »; needs the network.
 */
const { t } = useI18n()
const { busy, errorKey, fileName, download } = useServerExport()

const success = computed(() => (fileName.value ? t('export.success', { fileName: fileName.value }) : ''))
</script>

<template>
  <div class="flex flex-col items-start gap-3">
    <p class="max-w-prose text-sm text-cocoa-soft">{{ t('export.server.hint') }}</p>
    <BaseButton variant="secondary" :loading="busy" data-testid="export-server" @click="download">
      <CloudDownload class="size-4" aria-hidden="true" />
      {{ busy ? t('export.server.busy') : t('export.server.button') }}
    </BaseButton>
    <p role="status" aria-live="polite" class="sr-only" data-testid="export-server-status">
      {{ success }}
    </p>
    <BaseAlert v-if="errorKey" tone="error">{{ t(errorKey) }}</BaseAlert>
  </div>
</template>
