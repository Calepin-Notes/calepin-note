<script setup lang="ts">
import { computed } from 'vue'

/**
 * Progress bar of a sequence of steps. `label` says the same in words
 * ("Step 2 of 5"): it is shown above the bar and read when it changes, so
 * the bar itself is hidden from screen readers.
 */
interface Props {
  value: number
  max: number
  label: string
}

const props = defineProps<Props>()
const percent = computed(() => {
  if (props.max <= 0) return 0
  return Math.round((Math.min(Math.max(props.value, 0), props.max) / props.max) * 100)
})
</script>

<template>
  <div class="flex flex-col gap-1">
    <p class="font-mono text-xs text-ink-soft" role="status" aria-live="polite">{{ props.label }}</p>
    <div
      aria-hidden="true"
      data-testid="progress-bar"
      class="h-1.5 overflow-hidden rounded-pill bg-surface-muted"
    >
      <div
        class="h-full w-(--progress) rounded-pill bg-accent-strong motion-safe:transition-all"
        :style="{ '--progress': `${percent}%` }"
      />
    </div>
  </div>
</template>
