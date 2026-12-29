<script setup lang="ts">
/**
 * Icon-only button, a toggle with `pressed`. The fill of a pressed button is
 * too close to the bar behind it to show alone: an accent-strong line under the
 * icon, 3:1 or more on that fill in every theme, tells it too (issue #317).
 */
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
    class="inline-flex size-7 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-control text-ink-soft transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:bg-selected aria-pressed:text-accent-strong aria-pressed:relative aria-pressed:after:absolute aria-pressed:after:inset-x-1.5 aria-pressed:after:bottom-0.5 aria-pressed:after:h-0.5 aria-pressed:after:rounded-pill aria-pressed:after:bg-accent-strong"
  >
    <slot />
  </button>
</template>
