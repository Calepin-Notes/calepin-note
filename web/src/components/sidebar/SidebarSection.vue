<script setup lang="ts">
interface Props {
  title: string
}

const props = defineProps<Props>()
</script>

<template>
  <section class="flex flex-col gap-0.5">
    <div class="flex min-h-11 items-center justify-between pl-2">
      <h2 class="font-mono text-xs font-medium tracking-wider text-cocoa-soft uppercase">
        {{ props.title }}
      </h2>
      <slot name="action" />
    </div>
    <slot />
  </section>
</template>
