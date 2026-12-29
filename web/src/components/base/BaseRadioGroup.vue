<script setup lang="ts" generic="T extends string">
import { useId } from 'vue'

/**
 * A short list of exclusive choices, shown as a row of pills. Native radio
 * inputs inside a fieldset: arrow keys move the choice, the legend names
 * the group for screen readers.
 */
export interface RadioOption<V extends string> {
  value: V
  label: string
}

interface Props {
  legend: string
  options: readonly RadioOption<T>[]
  /** Keeps the legend for screen readers only. */
  hideLegend?: boolean
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { hideLegend: false, disabled: false })
defineSlots<{
  /** Drawn before the label of each option (a color swatch, an icon). */
  icon?: (scope: { option: RadioOption<T> }) => unknown
}>()
const model = defineModel<T>({ required: true })
const name = useId()
</script>

<template>
  <fieldset :disabled="props.disabled" class="flex min-w-0 flex-col gap-1.5">
    <legend class="mb-1 text-xs font-semibold text-ink-soft" :class="{ 'sr-only': props.hideLegend }">
      {{ props.legend }}
    </legend>
    <div class="flex flex-wrap gap-1 rounded-control border border-control bg-surface p-0.5 self-start">
      <label
        v-for="option in props.options"
        :key="option.value"
        class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer items-center gap-1.5 rounded-tile px-3 text-ui font-semibold text-ink-soft transition-colors hover:text-ink has-checked:bg-selected has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-strong"
        :class="{ 'cursor-not-allowed opacity-60': props.disabled }"
      >
        <input v-model="model" type="radio" class="sr-only" :name="name" :value="option.value" />
        <slot name="icon" :option="option" />
        {{ option.label }}
      </label>
    </div>
  </fieldset>
</template>
