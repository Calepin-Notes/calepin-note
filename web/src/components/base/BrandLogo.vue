<script setup lang="ts">
import { computed } from 'vue'
import { brand, hasLogoTile, isDarkTheme } from '@calepin/shared/brand'
import { useTheme } from '@/composables/useTheme'
import logoUrl from '@/assets/brand/calepin-notes-logo.svg'
import logoInverseUrl from '@/assets/brand/calepin-notes-logo-inverse.svg'
import symbolUrl from '@/assets/brand/calepin-notes-symbole.svg'
import symbolInverseUrl from '@/assets/brand/calepin-notes-symbole-inverse.svg'

interface Props {
  /** Below 140 px wide, the brief asks for the symbol alone. */
  compact?: boolean
  /** The full logo 32 px high instead of 40, 152 px wide (the sidebar). */
  small?: boolean
}

const props = withDefaults(defineProps<Props>(), { compact: false, small: false })
const { theme } = useTheme()

/**
 * The brief allows neither version of the logo on dark Calepin's grounds: the
 * standard one stands there on a butter tile, whose padding completes the clear space around the logo (a
 * third of the symbol's height; the full logo's file already has a part of it).
 */
const onTile = computed(() => hasLogoTile(theme.value))
const tilePadding = computed(() => {
  if (props.compact) return 'p-2'
  return props.small ? 'px-1.25 py-0.75' : 'px-1.5 py-0.75'
})
const height = computed(() => {
  if (props.compact) return onTile.value ? 'h-6' : 'h-8'
  return props.small ? 'h-8' : 'h-10'
})

/** The kit's files, as they are: the inverse ones (page name) straight on a dark ground only. */
const source = computed(() => {
  const dark = isDarkTheme(theme.value) && !onTile.value
  if (props.compact) return dark ? symbolInverseUrl : symbolUrl
  return dark ? logoInverseUrl : logoUrl
})
</script>

<template>
  <span
    v-if="onTile"
    class="inline-flex shrink-0 rounded-control bg-logo-tile"
    :class="tilePadding"
    data-testid="logo-tile"
  >
    <img :src="source" :alt="brand.name" class="w-auto max-w-none" :class="height" />
  </span>
  <img v-else :src="source" :alt="brand.name" class="w-auto" :class="height" />
</template>
