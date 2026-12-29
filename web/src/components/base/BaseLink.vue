<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'

interface Props {
  to: RouteLocationRaw
}

const props = defineProps<Props>()
</script>

<template>
  <RouterLink :to="props.to" class="font-semibold text-accent-strong underline underline-offset-2">
    <slot />
  </RouterLink>
</template>
