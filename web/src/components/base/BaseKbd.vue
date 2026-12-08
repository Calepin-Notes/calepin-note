<script setup lang="ts">
import { computed } from 'vue'
import { formatBinding, isApplePlatform } from '@/helpers/key_display'

/**
 * A keyboard shortcut as key caps, in the platform's notation (⌘⇧D on
 * macOS, Ctrl+Shift+D elsewhere); a sequence shows one cap per chord.
 */
interface Props {
  binding: string
}

const props = defineProps<Props>()
const apple = isApplePlatform(navigator)
const chords = computed(() => formatBinding(props.binding, apple))
</script>

<template>
  <span class="inline-flex items-center gap-1" data-testid="kbd">
    <kbd
      v-for="(chord, index) in chords"
      :key="index"
      class="rounded-tile border-2 border-outline bg-cream px-1.5 font-mono text-xs font-medium text-cocoa"
      >{{ chord }}</kbd
    >
  </span>
</template>
