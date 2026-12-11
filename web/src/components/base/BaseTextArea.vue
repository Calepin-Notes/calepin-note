<script setup lang="ts">
import { useId } from 'vue'

/**
 * Multi-line text field with its label, like `BaseTextField`.
 */
interface Props {
  label: string
  rows?: number
  hint?: string
  required?: boolean
  /** Longest value, in UTF-16 code units. */
  maxlength?: number
}

const props = withDefaults(defineProps<Props>(), {
  rows: 3,
  hint: undefined,
  required: false,
  maxlength: undefined,
})

const model = defineModel<string>({ required: true })
const id = useId()
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <label :for="id" class="text-xs font-semibold text-cocoa-soft">{{ props.label }}</label>
    <textarea
      :id="id"
      v-model="model"
      :rows="props.rows"
      :required="props.required"
      :maxlength="props.maxlength"
      :aria-describedby="props.hint ? `${id}-help` : undefined"
      class="w-full min-w-0 rounded-control border border-outline bg-white px-2.5 py-1.5 text-ui pointer-coarse:text-base text-cocoa outline-none focus:border-coral"
    ></textarea>
    <p v-if="props.hint" :id="`${id}-help`" class="text-xs text-cocoa-soft">{{ props.hint }}</p>
  </div>
</template>
