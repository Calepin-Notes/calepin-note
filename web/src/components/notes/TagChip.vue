<script setup lang="ts">
import type { Tag } from '@calepin/shared'
import { pastelClass } from '@/helpers/pastel'

interface Props {
  tag: Tag
}

const props = defineProps<Props>()
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-pill px-2 py-0.5 font-mono text-xs text-cocoa"
    :class="pastelClass(props.tag.color)"
  >
    #{{ props.tag.name }}
    <slot />
  </span>
</template>
