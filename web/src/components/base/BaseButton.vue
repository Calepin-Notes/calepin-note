<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

/**
 * Compact button of the design system (28px, 44px on a touch screen). With `to`, the same look on a
 * RouterLink (in-app navigation): `type`, `loading` and `disabled` only
 * apply to the button.
 */
interface Props {
  variant?: 'primary' | 'secondary'
  type?: 'button' | 'submit'
  loading?: boolean
  disabled?: boolean
  block?: boolean
  to?: RouteLocationRaw
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  type: 'button',
  loading: false,
  disabled: false,
  block: false,
  to: undefined,
})

const base =
  'inline-flex min-h-7 pointer-coarse:min-h-11 items-center justify-center gap-1.5 rounded-control px-3 text-ui font-semibold whitespace-nowrap transition-colors'

const variants: Record<NonNullable<Props['variant']>, string> = {
  primary: 'bg-coral-deep text-cream hover:bg-coral-deep/90',
  secondary: 'bg-white text-cocoa border border-outline hover:bg-butter',
}
</script>

<template>
  <RouterLink
    v-if="props.to"
    :to="props.to"
    :class="[base, variants[props.variant], { 'w-full': props.block }]"
  >
    <slot />
  </RouterLink>
  <button
    v-else
    :type="props.type"
    :disabled="props.disabled || props.loading"
    :aria-busy="props.loading"
    class="disabled:cursor-not-allowed disabled:opacity-60"
    :class="[base, variants[props.variant], { 'w-full': props.block }]"
  >
    <slot />
  </button>
</template>
