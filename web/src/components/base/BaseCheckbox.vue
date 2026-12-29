<script setup lang="ts">
interface Props {
  label: string
  indeterminate?: boolean
}

const props = withDefaults(defineProps<Props>(), { indeterminate: false })
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="inline-flex size-7 pointer-coarse:size-11 shrink-0 cursor-pointer items-center justify-center">
    <input
      v-model="model"
      type="checkbox"
      :aria-label="props.label"
      :indeterminate="props.indeterminate"
      class="size-4 cursor-pointer accent-accent-strong"
    />
  </label>
</template>
