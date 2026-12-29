<script setup lang="ts">
import type { Tag } from '@calepin/shared'
import { pastelClass } from '@/helpers/pastel'
import BaseBadge from '@/components/base/BaseBadge.vue'

interface Props {
  /** A tag, or what a tag will be (starter content): only its name and color show. */
  tag: Pick<Tag, 'name' | 'color'>
}

const props = defineProps<Props>()
</script>

<template>
  <BaseBadge tone="plain" :class="pastelClass(props.tag.color)">
    #{{ props.tag.name }}
    <slot />
  </BaseBadge>
</template>
