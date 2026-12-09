<script setup lang="ts">
import { computed } from 'vue'
import { fuzzySegments } from '@/helpers/fuzzy_highlight'

/**
 * A text with the characters a fuzzy query matched marked (palette and
 * filterable menus, SPEC §8.5). Marks are bolder and underlined, never
 * told apart by color alone.
 */
interface Props {
  text: string
  query?: string
}

const props = withDefaults(defineProps<Props>(), { query: '' })
const segments = computed(() => fuzzySegments(props.text, props.query))
</script>

<template>
  <span
    ><template v-for="(segment, index) in segments" :key="index"
      ><mark v-if="segment.matched" class="bg-transparent font-bold text-coral-deep underline">{{
        segment.text
      }}</mark
      ><template v-else>{{ segment.text }}</template></template
    ></span
  >
</template>
