<script setup lang="ts">
import { computed } from 'vue'
import { pastelClass } from '@/helpers/pastel'

interface Props {
  /** Pastel token (mint, lavender, rose, sun). */
  color: string | null
  /** `dot`: a 10px round swatch (tags); `sm`/`md`: a square tile holding an icon. */
  size?: 'dot' | 'sm' | 'md'
}

const props = withDefaults(defineProps<Props>(), { size: 'md' })
const sizes = { dot: 'size-2.5 rounded-pill', sm: 'size-4 rounded-tile', md: 'size-6 rounded-tile' } as const
const classes = computed(() => [pastelClass(props.color), sizes[props.size]])
</script>

<template>
  <span
    aria-hidden="true"
    class="inline-flex shrink-0 items-center justify-center text-cocoa"
    :class="classes"
    data-testid="pastel-tile"
  >
    <slot />
  </span>
</template>
