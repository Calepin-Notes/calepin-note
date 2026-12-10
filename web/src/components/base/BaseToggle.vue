<script setup lang="ts">
/**
 * Checkbox with a visible label, for settings.
 */
interface Props {
  label: string
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { disabled: false })
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <label
    class="inline-flex min-h-7 pointer-coarse:min-h-11 cursor-pointer items-center gap-2 text-ui text-cocoa"
    :class="{ 'cursor-not-allowed opacity-60': props.disabled }"
  >
    <input v-model="model" type="checkbox" :disabled="props.disabled" class="size-4 cursor-pointer accent-coral-deep" />
    {{ props.label }}
  </label>
</template>
