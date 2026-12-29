<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'

/** « Conflit » pill on a conflict copy (SPEC §6): icon and text, not color alone. */
const { t } = useI18n()
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-pill bg-warning-tint px-1.5 font-mono text-xs text-cocoa"
    data-testid="conflict-badge"
  >
    <TriangleAlert class="size-3" aria-hidden="true" />
    {{ t('notes.conflict.badge') }}
  </span>
</template>
