<script setup lang="ts">
import { computed } from 'vue'
import { brand, isDarkTheme } from '@calepin/shared/brand'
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

/** The kit's inverse files (cream name) on the dark themes, as they are. */
const source = computed(() => {
  const dark = isDarkTheme(theme.value)
  if (props.compact) return dark ? symbolInverseUrl : symbolUrl
  return dark ? logoInverseUrl : logoUrl
})
</script>

<template>
  <img :src="source" :alt="brand.name" :class="props.compact || props.small ? 'h-8 w-auto' : 'h-10 w-auto'" />
</template>
