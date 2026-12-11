<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { isEmptyImport } from '@/helpers/import_report'
import { useImportsStore } from '@/stores/imports'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import ImportReportDetails from './ImportReportDetails.vue'

/**
 * Report of the last import, or of the last re-attachment of images (SPEC
 * §8.8), shown until dismissed: what was created and everything left out
 * (images with the reason, long notes, skipped files with the reason), so
 * nothing disappears silently.
 */
const { t } = useI18n()
const imports = useImportsStore()

const report = computed(() => imports.report)
const reattached = computed(() => report.value?.kind === 'reattach')
const lines = computed(() => {
  const value = report.value
  if (!value) return []
  const counts = [
    { key: 'notebooks', count: value.notebooks },
    { key: 'tags', count: value.tags },
    { key: 'images', count: value.images },
    { key: 'truncated', count: value.truncated },
  ] as const
  // A re-attachment imports no note: « no note imported » would mislead.
  const notes = reattached.value ? [] : [{ key: 'notes', text: t('import.report.notes', value.notes) }]
  return [
    ...notes,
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
      <p v-else-if="isEmptyImport(report)">
        {{ reattached ? t('import.reattach.empty') : t('import.empty') }}
      </p>
      <p v-else class="font-semibold">
        {{ reattached ? t('import.reattach.title') : t('import.report.title') }}
      </p>
      <ul v-if="!isEmptyImport(report) && lines.length > 0" class="list-disc pl-5">
        <li v-for="line in lines" :key="line.key" :data-testid="`import-report-${line.key}`">
          {{ line.text }}
        </li>
      </ul>
      <ImportReportDetails
        v-if="report.imageFailures.length > 0"
        :summary="t('import.report.imageFailures', report.imageFailures.length)"
        test-id="import-report-image-failures"
      >
        <ul class="list-disc pl-5">
          <li
            v-for="(image, index) in report.imageFailures"
            :key="`${index}:${image.note}:${image.name}`"
            class="break-words"
          >
            {{
              t('import.report.imageFailure', {
                note: image.note,
                name: image.name,
                reason: t(`import.imageReason.${image.reason}`),
              })
            }}
          </li>
        </ul>
      </ImportReportDetails>
      <ImportReportDetails
        v-if="report.skipped.length > 0"
        :summary="t('import.report.skipped', report.skipped.length)"
        test-id="import-report-skipped"
      >
        <ul class="list-disc pl-5">
          <li v-for="(file, index) in report.skipped" :key="`${index}:${file.path}`" class="break-words">
            {{
              t('import.report.skippedFile', { path: file.path, reason: t(`import.reason.${file.reason}`) })
            }}
          </li>
        </ul>
      </ImportReportDetails>
      <ImportReportDetails v-if="report.failed" :summary="t('import.details')">
        <p class="font-mono break-words" data-testid="import-failure-detail">{{ report.failed }}</p>
      </ImportReportDetails>
      <BaseButton variant="secondary" @click="imports.dismiss()">{{ t('import.dismiss') }}</BaseButton>
    </div>
  </BaseAlert>
</template>
