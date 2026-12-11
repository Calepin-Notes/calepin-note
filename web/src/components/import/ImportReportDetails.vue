<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

/** A folded list of details in the import report (skipped files, images left out, technical reason). */
interface Props {
  summary: string
  /** `data-testid` of the summary line. */
  testId?: string
}

defineProps<Props>()
</script>

<template>
  <details class="group text-xs text-cocoa-soft">
    <summary
      class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer list-none items-center gap-1"
      :data-testid="testId"
    >
      <ChevronRight class="size-3 transition-transform group-open:rotate-90" aria-hidden="true" />
      {{ summary }}
    </summary>
    <slot />
  </details>
</template>
