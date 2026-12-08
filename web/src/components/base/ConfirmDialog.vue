<script setup lang="ts">
import BaseButton from './BaseButton.vue'
import BaseDialog from './BaseDialog.vue'

interface Props {
  title: string
  body: string
  confirmLabel: string
  cancelLabel: string
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ confirm: [] }>()

function confirm() {
  open.value = false
  emit('confirm')
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="props.title">
    <p class="text-sm text-cocoa-soft">{{ props.body }}</p>
    <template #actions>
      <BaseButton variant="secondary" @click="open = false">{{ props.cancelLabel }}</BaseButton>
      <BaseButton @click="confirm">{{ props.confirmLabel }}</BaseButton>
    </template>
  </BaseDialog>
</template>
