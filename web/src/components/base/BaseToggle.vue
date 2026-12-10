<script setup lang="ts">
import { useId } from 'vue'

/**
 * Checkbox with a visible label, for settings; an optional hint under it
 * says what the setting does.
 */
interface Props {
  label: string
  hint?: string
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { hint: undefined, disabled: false })
const model = defineModel<boolean>({ required: true })
const id = useId()
</script>

<template>
  <div class="flex flex-col gap-1">
    <label
      class="inline-flex min-h-7 pointer-coarse:min-h-11 cursor-pointer items-center gap-2 text-ui text-cocoa"
      :class="{ 'cursor-not-allowed opacity-60': props.disabled }"
    >
      <input
        v-model="model"
        type="checkbox"
        :disabled="props.disabled"
        :aria-describedby="props.hint ? `${id}-hint` : undefined"
        class="size-4 cursor-pointer accent-coral-deep"
      />
      {{ props.label }}
    </label>
    <p v-if="props.hint" :id="`${id}-hint`" class="text-xs text-cocoa-soft">{{ props.hint }}</p>
  </div>
</template>
