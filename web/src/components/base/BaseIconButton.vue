<script setup lang="ts">
interface Props {
  /** Accessible name, also shown as a tooltip. */
  label: string
  type?: 'button' | 'submit'
  pressed?: boolean | undefined
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { type: 'button', pressed: undefined, disabled: false })
</script>

<template>
  <button
    :type="props.type"
    :aria-label="props.label"
    :title="props.label"
    :aria-pressed="props.pressed"
    :disabled="props.disabled"
    class="inline-flex size-7 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-control text-cocoa-soft transition-colors hover:bg-hover hover:text-cocoa disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:bg-selected aria-pressed:text-coral-deep"
  >
    <slot />
  </button>
</template>
