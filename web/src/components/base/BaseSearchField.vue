<script setup lang="ts">
import { ref, useId } from 'vue'
import { Search, X } from 'lucide-vue-next'
import BaseIconButton from './BaseIconButton.vue'

/**
 * Search field: magnifier, text, then what the caller adds after it (count,
 * previous and next…). Attributes and listeners go to the input, so that a
 * caller can make it a combobox; `class` stays on the whole.
 */
interface Props {
  label: string
  /** Shows the label above the field, otherwise it is for screen readers only. */
  labelShown?: boolean
  placeholder?: string
  /** Names the button that empties the field; no button without it. */
  clearLabel?: string
}

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<Props>(), {
  labelShown: false,
  placeholder: undefined,
  clearLabel: undefined,
})
const model = defineModel<string>({ required: true })
const id = useId()
const input = ref<HTMLInputElement | null>(null)

function clear(): void {
  model.value = ''
  input.value?.focus()
}

defineExpose({
  focus: () => input.value?.focus(),
  select: () => input.value?.select(),
})
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1" :class="$attrs.class">
    <label v-if="props.labelShown" :for="id" class="text-xs font-semibold text-ink-soft">{{
      props.label
    }}</label>
    <div
      class="flex items-center gap-1.5 rounded-control border border-control bg-surface pl-2.5 pr-0.5 outline-offset-1 outline-accent-strong has-[input:focus-visible]:outline-2"
    >
      <Search class="size-4 shrink-0 text-ink-soft" aria-hidden="true" />
      <input
        :id="id"
        ref="input"
        v-model="model"
        type="text"
        enterkeyhint="search"
        autocomplete="off"
        spellcheck="false"
        :aria-label="props.labelShown ? undefined : props.label"
        :placeholder="props.placeholder"
        v-bind="{ ...$attrs, class: undefined }"
        class="min-h-7 pointer-coarse:min-h-11 min-w-0 flex-1 bg-transparent text-sm pointer-coarse:text-base text-ink outline-none"
      />
      <BaseIconButton v-if="props.clearLabel && model !== ''" :label="props.clearLabel" @click="clear">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <slot />
    </div>
  </div>
</template>
