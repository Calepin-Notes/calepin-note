<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'

/**
 * Compact button of the design system (28px, 44px on a touch screen).
 * `danger` confirms what cannot be taken back (a deletion). With `to`, the same look on a
 * RouterLink (in-app navigation): `type`, `loading` and `disabled` only
 * apply to the button.
 */
interface Props {
  variant?: 'primary' | 'secondary' | 'danger'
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
  // Hover keeps the fill under the text (a lighter fill drops below WCAG AA, 4.13:1) and adds an inner ring.
  primary: 'bg-coral-deep text-cream hover:inset-ring-2 hover:inset-ring-white/35',
  danger: 'bg-danger text-cream hover:inset-ring-2 hover:inset-ring-white/35',
  // Its fill can be the page's own color (Nord, Solarized…): the border alone draws it, at 3:1 or more (brand.spec.ts).
  secondary: 'bg-white text-cocoa border border-cocoa-soft/75 hover:bg-butter',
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
