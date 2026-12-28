<script setup lang="ts">
import { nextTick, ref, useId } from 'vue'
import { ChevronDown } from 'lucide-vue-next'

export interface SelectOption {
  value: string
  label: string
}

interface Props {
  label: string
  options: readonly SelectOption[]
  /** Keeps the label for screen readers only. */
  hideLabel?: boolean
  placeholder?: string
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  hideLabel: false,
  placeholder: undefined,
  disabled: false,
})
const model = defineModel<string>({ required: true })
const id = useId()
const select = ref<HTMLSelectElement | null>(null)

/**
 * Controlled select: when the parent keeps its value (a select used as an
 * action, reset after each choice), the chosen option is not left on screen
 * and the same choice can be made again. The element is kept, so is focus.
 */
async function onChange(event: Event) {
  model.value = (event.target as HTMLSelectElement).value
  await nextTick()
  if (select.value && select.value.value !== model.value) select.value.value = model.value
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <label :for="id" class="text-xs font-semibold text-cocoa-soft" :class="{ 'sr-only': props.hideLabel }">{{
      props.label
    }}</label>
    <!-- The browser's own arrow and padding give way to those of BaseSearchSelect. -->
    <div class="relative flex min-w-0">
      <select
        :id="id"
        ref="select"
        :value="model"
        :disabled="props.disabled"
        class="peer min-h-7 pointer-coarse:min-h-11 w-full min-w-0 appearance-none truncate rounded-control border border-outline bg-white pr-8 pl-2.5 text-ui text-cocoa outline-none focus:border-coral disabled:cursor-not-allowed disabled:opacity-60"
        @change="onChange"
      >
        <option v-if="props.placeholder" value="" disabled>{{ props.placeholder }}</option>
        <option v-for="option in props.options" :key="option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>
      <ChevronDown
        class="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-cocoa-soft peer-disabled:opacity-60"
        aria-hidden="true"
      />
    </div>
  </div>
</template>
