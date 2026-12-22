<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { authApi } from '@/api/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { X } from 'lucide-vue-next'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

interface Props {
  email: string
  /** Phone (issue #56): one row, which the user may dismiss. */
  compact?: boolean
}

const props = withDefaults(defineProps<Props>(), { compact: false })
const emit = defineEmits<{ dismiss: [] }>()
const { t } = useI18n()
const { pending, errorKey, submit } = useFormSubmit()
const resent = ref(false)

async function resend() {
  resent.value = await submit(() => authApi.resendVerification().then(() => undefined))
}
</script>

<template>
  <BaseAlert :tone="errorKey ? 'error' : 'info'" :dense="props.compact">
    <div v-if="props.compact" class="flex items-center gap-2">
      <span class="min-w-0 flex-1">{{
        resent ? t('auth.verify.resent') : errorKey ? t(errorKey) : t('auth.verify.bannerShort')
      }}</span>
      <button
        v-if="!resent"
        type="button"
        class="min-h-11 shrink-0 font-semibold underline underline-offset-2 disabled:opacity-60"
        :disabled="pending"
        :aria-busy="pending"
        @click="resend"
      >
        {{ t('auth.verify.resendShort') }}
      </button>
      <BaseIconButton class="-mr-3" :label="t('auth.verify.dismiss')" @click="emit('dismiss')">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
    <div v-else class="flex flex-wrap items-center gap-3">
      <span>{{ t('auth.verify.banner', { email: props.email }) }}</span>
      <span v-if="resent">{{ t('auth.verify.resent') }}</span>
      <span v-else-if="errorKey">{{ t(errorKey) }}</span>
      <BaseButton v-if="!resent" variant="secondary" :loading="pending" @click="resend">
        {{ t('auth.verify.resend') }}
      </BaseButton>
    </div>
  </BaseAlert>
</template>
