<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { LoaderCircle } from 'lucide-vue-next'

/**
 * Compact button of the design system (28px, 44px on a touch screen).
 * `danger` confirms what cannot be taken back (a deletion); `quiet` is an
 * action beside the main ones (skip, clear): text alone until the pointer is
 * on it. While `loading`, a spinner takes the place of the label, which keeps
 * its width and its name for screen readers. With `to`, the same look on a
 * RouterLink (in-app navigation): `type`, `loading` and `disabled` only
 * apply to the button.
 */
interface Props {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger'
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
  'inline-flex min-h-7 pointer-coarse:min-h-11 items-center justify-center gap-1.5 rounded-control px-3 text-sm font-semibold whitespace-nowrap transition-colors'

const fills: Record<NonNullable<Props['variant']>, string> = {
  // Hover keeps the fill under the text (a lighter fill drops below WCAG AA, 4.13:1) and adds an inner ring.
  primary: 'bg-accent-strong hover:inset-ring-2 hover:inset-ring-surface/35',
  danger: 'bg-danger hover:inset-ring-2 hover:inset-ring-surface/35',
  // Its fill can be the page's own color (Nord, Solarized…): the border alone draws it, at 3:1 or more (brand.spec.ts).
  secondary: 'bg-surface border border-control hover:bg-hover',
  quiet: 'hover:bg-hover',
}

/** Apart from the fill: the spinner takes it while the label is transparent. */
const texts: Record<NonNullable<Props['variant']>, string> = {
  primary: 'text-page',
  danger: 'text-page',
  secondary: 'text-ink',
  quiet: 'text-ink',
}
</script>

<template>
  <RouterLink
    v-if="props.to"
    :to="props.to"
    :class="[base, fills[props.variant], texts[props.variant], { 'w-full': props.block }]"
  >
    <slot />
  </RouterLink>
  <button
    v-else
    :type="props.type"
    :disabled="props.disabled || props.loading"
    :aria-busy="props.loading"
    :class="[
      base,
      fills[props.variant],
      props.loading
        ? 'relative cursor-progress text-transparent'
        : [texts[props.variant], 'disabled:cursor-not-allowed disabled:opacity-60'],
      { 'w-full': props.block },
    ]"
  >
    <slot />
    <span
      v-if="props.loading"
      class="absolute inset-0 flex items-center justify-center"
      :class="texts[props.variant]"
      data-testid="button-spinner"
    >
      <LoaderCircle class="size-4 motion-safe:animate-spin motion-reduce:animate-pulse" aria-hidden="true" />
    </span>
  </button>
</template>
