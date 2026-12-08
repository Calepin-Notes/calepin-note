<script setup lang="ts">
import { brand } from '@calepin/shared/brand'
import logoUrl from '@/assets/brand/calepin-notes-logo.svg'
import symbolUrl from '@/assets/brand/calepin-notes-symbole.svg'

interface Props {
  /** Below 140 px wide, the brief asks for the symbol alone. */
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), { compact: false })
</script>

<template>
  <img
    :src="props.compact ? symbolUrl : logoUrl"
    :alt="brand.name"
    :class="props.compact ? 'h-8 w-auto' : 'h-10 w-auto'"
  />
</template>
