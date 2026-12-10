<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { isEmptyImport } from '@/helpers/import_report'
import { useImportsStore } from '@/stores/imports'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * Report of the last import (SPEC §8.8), shown until dismissed: what was
 * created and everything left out (images, long notes, skipped files with
 * the reason), so nothing disappears silently.
 */
const { t } = useI18n()
const imports = useImportsStore()

const report = computed(() => imports.report)
const lines = computed(() => {
  const value = report.value
  if (!value) return []
  const counts = [
    { key: 'notebooks', count: value.notebooks },
    { key: 'tags', count: value.tags },
    { key: 'images', count: value.images },
    { key: 'truncated', count: value.truncated },
  ] as const
  return [
    { key: 'notes', text: t('import.report.notes', value.notes) },
    ...counts
      .filter((line) => line.count > 0)
      .map((line) => ({ key: line.key, text: t(`import.report.${line.key}`, line.count) })),
  ]
})
</script>

<template>
  <BaseAlert v-if="report" :tone="report.failed === undefined ? 'info' : 'error'" data-testid="import-report">
    <div class="flex flex-col items-start gap-2">
      <p v-if="report.failed !== undefined" class="font-semibold">{{ t('import.failure') }}</p>
      <p v-else-if="isEmptyImport(report)">{{ t('import.empty') }}</p>
      <p v-else class="font-semibold">{{ t('import.report.title') }}</p>
      <ul v-if="!isEmptyImport(report)" class="list-disc pl-5">
        <li v-for="line in lines" :key="line.key" :data-testid="`import-report-${line.key}`">
          {{ line.text }}
        </li>
      </ul>
      <details v-if="report.skipped.length > 0" class="group text-xs text-cocoa-soft">
        <summary
          class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer list-none items-center gap-1"
          data-testid="import-report-skipped"
        >
          <ChevronRight class="size-3 transition-transform group-open:rotate-90" aria-hidden="true" />
          {{ t('import.report.skipped', report.skipped.length) }}
        </summary>
        <ul class="list-disc pl-5">
          <li v-for="(file, index) in report.skipped" :key="`${index}:${file.path}`" class="break-words">
            {{
              t('import.report.skippedFile', { path: file.path, reason: t(`import.reason.${file.reason}`) })
            }}
          </li>
        </ul>
      </details>
      <details v-if="report.failed" class="group text-xs text-cocoa-soft">
        <summary class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer list-none items-center gap-1">
          <ChevronRight class="size-3 transition-transform group-open:rotate-90" aria-hidden="true" />
          {{ t('import.details') }}
        </summary>
        <p class="font-mono break-words" data-testid="import-failure-detail">{{ report.failed }}</p>
      </details>
      <BaseButton variant="secondary" @click="imports.dismiss()">{{ t('import.dismiss') }}</BaseButton>
    </div>
  </BaseAlert>
</template>
