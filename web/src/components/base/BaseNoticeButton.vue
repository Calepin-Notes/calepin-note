<script setup lang="ts">
/** The action of a `BaseNotice` (Undo…): text and focus ring readable on its dark background. */
</script>

<template>
  <button
    type="button"
    class="pointer-events-auto min-h-7 pointer-coarse:min-h-11 shrink-0 rounded-control px-2 font-semibold underline focus-visible:outline-cream"
  >
    <slot />
  </button>
</template>
