<script setup lang="ts">
import type { Tag } from '@calepin/shared'
import { pastelClass } from '@/helpers/pastel'

interface Props {
  /** A tag, or what a tag will be (starter content): only its name and color show. */
  tag: Pick<Tag, 'name' | 'color'>
}

const props = defineProps<Props>()
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-pill px-1.5 font-mono text-xs text-cocoa"
    :class="pastelClass(props.tag.color)"
  >
    #{{ props.tag.name }}
    <slot />
  </span>
</template>
