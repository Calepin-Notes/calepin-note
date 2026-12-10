<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useCopy } from '@/composables/useCopy'

const { t } = useI18n()
const { notice } = useCopy()
</script>

<template>
  <!-- Always rendered: a live region must exist before its text changes. -->
  <p
    role="status"
    class="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-control px-3 py-1 text-ui shadow-float"
    :class="notice ? 'bg-cocoa text-cream' : 'sr-only'"
    data-testid="copy-notice"
  >
    <template v-if="notice">{{ t(`app.copy.${notice}`) }}</template>
  </p>
</template>
