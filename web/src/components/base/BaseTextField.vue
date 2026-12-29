<script setup lang="ts">
import { ref, useId } from 'vue'
import { CircleAlert } from 'lucide-vue-next'

interface Props {
  label: string
  type?: 'text' | 'email' | 'password'
  autocomplete?: string
  /** Keyboard a touch screen shows: `numeric` for a code made of digits. */
  inputmode?: 'text' | 'numeric'
  hint?: string
  error?: string | null
  required?: boolean
  /** Longest value, in UTF-16 code units (like the server's limits). */
  maxlength?: number
}

const props = withDefaults(defineProps<Props>(), {
  type: 'text',
  autocomplete: 'off',
  inputmode: undefined,
  hint: undefined,
  error: null,
  required: false,
  maxlength: undefined,
})

const model = defineModel<string>({ required: true })
const id = useId()
const input = ref<HTMLInputElement | null>(null)

function focus(): void {
  input.value?.focus()
}

/** After a refusal (`useAskAgain`): the focus is back here, and what is typed next replaces the text. */
function askAgain(): void {
  input.value?.focus()
  input.value?.select()
}

defineExpose({ focus, askAgain })
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <label :for="id" class="text-xs font-semibold text-cocoa-soft">{{ props.label }}</label>
    <input
      :id="id"
      ref="input"
      v-model="model"
      :type="props.type"
      :autocomplete="props.autocomplete"
      :inputmode="props.inputmode"
      :required="props.required"
      :maxlength="props.maxlength"
      :aria-invalid="props.error ? 'true' : undefined"
      :aria-describedby="props.error || props.hint ? `${id}-help` : undefined"
      class="min-h-7 pointer-coarse:min-h-11 w-full min-w-0 rounded-control border border-outline bg-white px-2.5 text-ui pointer-coarse:text-base text-cocoa aria-[invalid=true]:border-danger"
    />
    <p
      v-if="props.error || props.hint"
      :id="`${id}-help`"
      class="flex items-start gap-1 text-xs"
      :class="props.error ? 'text-danger' : 'text-cocoa-soft'"
    >
      <CircleAlert v-if="props.error" class="size-4 shrink-0" aria-hidden="true" />
      <span class="min-w-0">{{ props.error ?? props.hint }}</span>
    </p>
  </div>
</template>
