<script setup lang="ts">
/**
 * Place that holds nothing yet: what is missing, what goes there (`hint`),
 * and in the default slot the buttons that fill it.
 */
interface Props {
  text: string
  hint?: string
  /** In the middle of a wide pane rather than at the top of a list. */
  centered?: boolean
}

const props = withDefaults(defineProps<Props>(), { hint: undefined, centered: false })
</script>

<template>
  <div
    class="flex flex-col gap-3 text-cocoa-soft"
    :class="{ 'm-auto max-w-sm items-center text-center': props.centered }"
  >
    <div class="flex flex-col gap-1">
      <p class="font-semibold text-cocoa" data-testid="empty-state-text">{{ props.text }}</p>
      <p v-if="props.hint" class="text-sm">{{ props.hint }}</p>
    </div>
    <div v-if="$slots.default" class="flex flex-wrap gap-2" :class="{ 'justify-center': props.centered }">
      <slot />
    </div>
  </div>
</template>
