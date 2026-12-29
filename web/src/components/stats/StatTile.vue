<script setup lang="ts">
import PastelTile from '@/components/base/PastelTile.vue'

/**
 * One figure of the activity summary, an item of the list the page holds:
 * the value first, then what it counts. The icon goes in the default slot.
 */
interface Props {
  label: string
  value: string
  /** Pastel token of the icon tile (mint, lavender, rose, sun). */
  color: string
}

const props = defineProps<Props>()
</script>

<template>
  <li class="flex items-center gap-3 rounded-card border border-line bg-surface p-3" data-testid="stat-tile">
    <PastelTile :color="props.color"><slot /></PastelTile>
    <p class="flex min-w-0 flex-col">
      <span class="font-display text-lg font-semibold text-ink tabular-nums" data-testid="stat-value">{{
        props.value
      }}</span>
      <span class="text-xs text-ink-soft">{{ props.label }}</span>
    </p>
  </li>
</template>
