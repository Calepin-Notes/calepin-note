<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'

interface Props {
  pending: boolean
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ logout: [wipe: boolean] }>()
const { t } = useI18n()
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('notes.logout.title')">
    <p class="text-sm text-cocoa-soft">{{ t('notes.logout.body') }}</p>
    <template #actions>
      <BaseButton variant="secondary" @click="open = false">{{ t('notes.confirm.cancel') }}</BaseButton>
      <BaseButton variant="secondary" :loading="props.pending" @click="emit('logout', true)">{{
        t('notes.logout.wipe')
      }}</BaseButton>
      <BaseButton :loading="props.pending" @click="emit('logout', false)">{{
        t('notes.logout.keep')
      }}</BaseButton>
    </template>
  </BaseDialog>
</template>
