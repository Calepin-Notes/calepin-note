<script setup lang="ts">
import { computed } from 'vue'
import { highlightSegments } from '@/helpers/search_text'
import type { SearchPattern } from '@/helpers/text_search'

/**
 * A text with the parts matching the search marked (SPEC §8.5). The mark
 * has a background and a bolder weight: never the color alone.
 */
interface Props {
  text: string
  terms?: readonly SearchPattern[]
}

const props = withDefaults(defineProps<Props>(), { terms: () => [] })
const segments = computed(() => highlightSegments(props.text, props.terms))
</script>

<template>
  <span
    ><template v-for="(segment, index) in segments" :key="index"
      ><mark
        v-if="segment.match"
        class="rounded-sm bg-sun font-bold text-cocoa"
        data-testid="search-highlight"
        >{{ segment.text }}</mark
      ><template v-else>{{ segment.text }}</template></template
    ></span
  >
</template>
