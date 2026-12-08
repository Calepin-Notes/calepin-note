<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { authApi } from '@/api/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

interface Props {
  email: string
}

const props = defineProps<Props>()
const { t } = useI18n()
const { pending, errorKey, submit } = useFormSubmit()
const resent = ref(false)

async function resend() {
  resent.value = await submit(() => authApi.resendVerification().then(() => undefined))
}
</script>

<template>
  <BaseAlert :tone="errorKey ? 'error' : 'info'">
    <div class="flex flex-wrap items-center gap-3">
      <span>{{ t('auth.verify.banner', { email: props.email }) }}</span>
      <span v-if="resent">{{ t('auth.verify.resent') }}</span>
      <span v-else-if="errorKey">{{ t(errorKey) }}</span>
      <BaseButton v-if="!resent" variant="secondary" :loading="pending" @click="resend">
        {{ t('auth.verify.resend') }}
      </BaseButton>
    </div>
  </BaseAlert>
</template>
