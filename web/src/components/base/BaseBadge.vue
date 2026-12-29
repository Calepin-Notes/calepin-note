<script setup lang="ts">
import type { Component } from 'vue'

/**
 * Small pill that says what something is (status, tag, shared, added…):
 * always words, with an icon when it helps, never a color alone. `plain`
 * leaves the background to the caller (pastels of the tags and statuses).
 */
interface Props {
  tone?: 'neutral' | 'surface' | 'success' | 'warning' | 'plain'
  icon?: Component
}

const props = withDefaults(defineProps<Props>(), { tone: 'neutral', icon: undefined })

const tones = {
  neutral: 'bg-surface-muted',
  surface: 'bg-surface',
  success: 'bg-success-tint',
  warning: 'bg-warning-tint',
  plain: '',
} as const
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-pill px-1.5 font-mono text-xs font-normal text-ink"
    :class="tones[props.tone]"
  >
    <component :is="props.icon" v-if="props.icon" class="size-3 shrink-0" aria-hidden="true" />
    <slot />
  </span>
</template>
