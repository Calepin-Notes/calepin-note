<script setup lang="ts">
import { computed } from 'vue'
import { pastelClass } from '@/helpers/pastel'

interface Props {
  /** Pastel token (mint, lavender, rose, sun). */
  color: string | null
  size?: 'sm' | 'md'
}

const props = withDefaults(defineProps<Props>(), { size: 'md' })
const sizes = { sm: 'size-5', md: 'size-7' } as const
const classes = computed(() => [pastelClass(props.color), sizes[props.size]])
</script>

<template>
  <span
    aria-hidden="true"
    class="inline-flex shrink-0 items-center justify-center rounded-tile text-cocoa"
    :class="classes"
    data-testid="pastel-tile"
  >
    <slot />
  </span>
</template>
