<script setup lang="ts">
import { computed } from 'vue'
import { useKeyNames } from '@/composables/useKeyNames'
import { formatBinding, isApplePlatform } from '@/helpers/key_display'

/**
 * A keyboard shortcut as key caps, in the platform's notation (⌘⇧D on
 * macOS, Ctrl+Shift+D elsewhere); a sequence shows one cap per chord.
 * Screen readers get the names of the keys instead of the symbols.
 */
interface Props {
  binding: string
}

const props = defineProps<Props>()
const { spoken } = useKeyNames()
const apple = isApplePlatform(navigator)
const chords = computed(() => formatBinding(props.binding, apple))
</script>

<template>
  <span class="relative inline-flex items-center gap-1" data-testid="kbd">
    <kbd
      v-for="(chord, index) in chords"
      :key="index"
      aria-hidden="true"
      class="rounded-tile border border-line bg-page px-1 font-mono text-xs font-medium text-ink"
      >{{ chord }}</kbd
    >
    <span class="sr-only">{{ spoken(props.binding) }}</span>
  </span>
</template>
