<script setup lang="ts">
interface Props {
  selected?: boolean
}

const props = withDefaults(defineProps<Props>(), { selected: false })
</script>

<template>
  <section
    class="rounded-card border bg-white p-4"
    :class="props.selected ? 'border-coral' : 'border-outline'"
  >
    <slot />
  </section>
</template>
