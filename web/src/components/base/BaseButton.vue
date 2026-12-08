<script setup lang="ts">
interface Props {
  variant?: 'primary' | 'secondary'
  type?: 'button' | 'submit'
  loading?: boolean
  disabled?: boolean
  block?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'primary',
  type: 'button',
  loading: false,
  disabled: false,
  block: false,
})

const variants: Record<NonNullable<Props['variant']>, string> = {
  primary: 'bg-coral-deep text-cream hover:bg-coral-deep/90',
  secondary: 'bg-white text-cocoa border-2 border-outline hover:bg-butter',
}
</script>

<template>
  <button
    :type="props.type"
    :disabled="props.disabled || props.loading"
    :aria-busy="props.loading"
    class="inline-flex min-h-11 items-center justify-center gap-2 rounded-pill px-6 font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-60"
    :class="[variants[props.variant], { 'w-full': props.block }]"
  >
    <slot />
  </button>
</template>
