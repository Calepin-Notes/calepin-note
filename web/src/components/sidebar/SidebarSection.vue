<script setup lang="ts">
interface Props {
  title: string
}

const props = defineProps<Props>()
</script>

<template>
  <section class="flex flex-col">
    <div class="flex min-h-7 pointer-coarse:min-h-11 items-center justify-between pl-1.5">
      <h2 class="text-xs font-medium text-cocoa-soft">
        {{ props.title }}
      </h2>
      <slot name="action" />
    </div>
    <slot />
  </section>
</template>
