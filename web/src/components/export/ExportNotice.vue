<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { useExportsStore, type ExportScope } from '@/stores/exports'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * Outcome of the last export started from `scopes`: a failure is shown
 * (and announced) until dismissed, as a translated message; the library's
 * own (English, technical) reason stays folded under « Détails techniques »; a success is announced to screen
 * readers, the browser showing the download itself; images left out of an
 * archive are said on screen, so that it is not taken for a full copy.
 */
interface Props {
  scopes: readonly ExportScope[]
}

const props = defineProps<Props>()
const { t } = useI18n()
const exports = useExportsStore()

const notice = computed(() =>
  exports.notice && props.scopes.includes(exports.notice.scope) ? exports.notice : null
)
const success = computed(() =>
  notice.value?.outcome === 'success' ? t('export.success', { fileName: notice.value.fileName ?? '' }) : ''
)
const missingImages = computed(() => notice.value?.missingImages ?? 0)
</script>

<template>
  <div data-testid="export-notice">
    <p role="status" aria-live="polite" class="sr-only">{{ success }}</p>
    <BaseAlert v-if="notice?.outcome === 'failure'" tone="error">
      <div class="flex flex-wrap items-center gap-3">
        <div>
          <p>{{ t('export.failure') }}</p>
          <details v-if="notice.detail" class="group text-xs text-cocoa-soft">
            <summary class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer list-none items-center gap-1">
              <ChevronRight class="size-3 transition-transform group-open:rotate-90" aria-hidden="true" />
              {{ t('export.details') }}
            </summary>
            <p class="font-mono break-words" data-testid="export-failure-detail">{{ notice.detail }}</p>
          </details>
        </div>
        <BaseButton variant="secondary" @click="exports.dismiss()">{{ t('export.dismiss') }}</BaseButton>
      </div>
    </BaseAlert>
    <BaseAlert v-else-if="missingImages > 0" data-testid="export-missing-images">
      <div class="flex flex-wrap items-center gap-3">
        <p>{{ t('export.missingImages', { count: missingImages }, missingImages) }}</p>
        <BaseButton variant="secondary" @click="exports.dismiss()">{{ t('export.dismiss') }}</BaseButton>
      </div>
    </BaseAlert>
  </div>
</template>
