<script setup lang="ts">
import { computed, ref } from 'vue'
import { ariaKeyShortcuts, isApplePlatform } from '@/helpers/key_display'
import BaseTooltip from './BaseTooltip.vue'

/**
 * Icon-only button, a toggle with `pressed`. The fill of a pressed button is
 * too close to the bar behind it to show alone: an accent-strong line under the
 * icon, 3:1 or more on that fill in every theme, tells it too (issue #317).
 */
interface Props {
  /** Accessible name, also shown as a tooltip. */
  label: string
  /** Keys that do the same (`mod+e`), shown in the tooltip. */
  binding?: string | undefined
  type?: 'button' | 'submit'
  pressed?: boolean | undefined
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  binding: undefined,
  type: 'button',
  pressed: undefined,
  disabled: false,
})
const button = ref<HTMLButtonElement | null>(null)
const keys = computed(() => ariaKeyShortcuts(props.binding, isApplePlatform(navigator)))
</script>

<template>
  <button
    ref="button"
    :type="props.type"
    :aria-label="props.label"
    :aria-keyshortcuts="keys"
    :aria-pressed="props.pressed"
    :disabled="props.disabled"
    class="inline-flex size-7 pointer-coarse:size-11 shrink-0 items-center justify-center rounded-control text-ink-soft transition-colors hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:bg-selected aria-pressed:text-accent-strong aria-pressed:relative aria-pressed:after:absolute aria-pressed:after:inset-x-1.5 aria-pressed:after:bottom-0.5 aria-pressed:after:h-0.5 aria-pressed:after:rounded-pill aria-pressed:after:bg-accent-strong"
  >
    <slot />
    <BaseTooltip :anchor="button" :text="props.label" :binding="props.binding" />
  </button>
</template>
