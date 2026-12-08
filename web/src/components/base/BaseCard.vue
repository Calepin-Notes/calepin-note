<script setup lang="ts">
interface Props {
  selected?: boolean
}

const props = withDefaults(defineProps<Props>(), { selected: false })
</script>

<template>
  <section
    class="rounded-card border-2 bg-white p-6"
    :class="props.selected ? 'border-coral' : 'border-outline'"
  >
    <slot />
  </section>
</template>
