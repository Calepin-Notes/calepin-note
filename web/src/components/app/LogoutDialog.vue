<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'

interface Props {
  pending: boolean
  /** i18n key of a failed sign-out, shown inside the dialog. */
  errorKey?: string | null
}

const props = withDefaults(defineProps<Props>(), { errorKey: null })
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ logout: [wipe: boolean] }>()
const { t } = useI18n()

// Erasing the device's data loses whatever is not on the server yet: it
// takes a second, explicit confirmation.
const confirmingWipe = ref(false)
watch(open, () => {
  confirmingWipe.value = false
})

function wipe() {
  if (!confirmingWipe.value) {
    confirmingWipe.value = true
    return
  }
  emit('logout', true)
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('notes.logout.title')">
    <p class="text-sm text-ink-soft">{{ t('notes.logout.body') }}</p>
    <p v-if="confirmingWipe" role="alert" class="text-sm font-semibold text-danger">
      {{ t('notes.logout.wipeWarning') }}
    </p>
    <AuthFormError :message-key="props.errorKey" />
    <template #actions>
      <BaseButton variant="secondary" @click="open = false">{{ t('notes.confirm.cancel') }}</BaseButton>
      <BaseButton :variant="confirmingWipe ? 'danger' : 'secondary'" :loading="props.pending" @click="wipe">{{
        confirmingWipe ? t('notes.logout.wipeConfirm') : t('notes.logout.wipe')
      }}</BaseButton>
      <BaseButton :loading="props.pending" @click="emit('logout', false)">{{
        t('notes.logout.keep')
      }}</BaseButton>
    </template>
  </BaseDialog>
</template>
