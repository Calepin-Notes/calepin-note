<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Download } from 'lucide-vue-next'
import { useExport } from '@/composables/useExport'
import { useExportsStore } from '@/stores/exports'
import BaseButton from '@/components/base/BaseButton.vue'
import ExportNotice from './ExportNotice.vue'

/**
 * « Exporter tout » (SPEC §7): every note as Markdown with a YAML header,
 * in one ZIP built on the device, so it works offline as a safety net.
 */
const { t } = useI18n()
const exports = useExportsStore()
const { exportAll } = useExport()
</script>

<template>
  <div class="flex flex-col items-start gap-3">
    <BaseButton :loading="exports.busy" data-testid="export-all" @click="exportAll">
      <Download class="size-4" aria-hidden="true" />
      {{ exports.busy ? t('export.busy') : t('export.all.button') }}
    </BaseButton>
    <ExportNotice :scopes="['all']" />
  </div>
</template>
