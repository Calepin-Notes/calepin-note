<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { twoFactorErrorCodes } from '@calepin/shared'
import { type SignInOutcome, useAuthStore } from '@/stores/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useTwoFactorCode } from '@/composables/useTwoFactorCode'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import TwoFactorCodeField from '@/components/auth/TwoFactorCodeField.vue'

interface Props {
  /** Address whose password was just accepted. */
  email: string
}

/**
 * Second step of the sign-in (SPEC §8.8): a code of the authenticator app
 * or a recovery code. `expired` when the server no longer waits for it (more
 * than ten minutes): the password is asked again. `pendingDeletion` when the
 * account is deleted: no session, the deletion may be cancelled.
 */
const props = defineProps<Props>()
const emit = defineEmits<{ done: []; back: []; expired: []; pendingDeletion: [] }>()
const { t } = useI18n()
const auth = useAuthStore()
const { pending, errorKey, submit } = useFormSubmit()
const { mode, text, input, malformedKey } = useTwoFactorCode()
const field = ref<InstanceType<typeof TwoFactorCodeField> | null>(null)

const expiredKey = `common.errors.${twoFactorErrorCodes.challengeExpired}`

async function onSubmit() {
  const body = input.value
  if (!body) {
    errorKey.value = malformedKey.value
    field.value?.askAgain()
    return
  }
  let outcome = 'signed-in' as SignInOutcome
  const ok = await submit(async () => {
    outcome = await auth.completeTwoFactor(props.email, body)
  })
  if (ok) return outcome === 'pending-deletion' ? emit('pendingDeletion') : emit('done')
  if (errorKey.value === expiredKey) return emit('expired')
  field.value?.askAgain()
}

/** The server is told to forget the accepted password; the page does not wait for it. */
function goBack() {
  void auth.cancelTwoFactor()
  emit('back')
}

onMounted(() => field.value?.focus())
</script>

<template>
  <form class="flex flex-col gap-3" novalidate data-testid="two-factor-step" @submit.prevent="onSubmit">
    <p class="text-sm text-cocoa-soft">
      {{ mode === 'recovery' ? t('auth.twoFactor.introRecovery') : t('auth.twoFactor.intro') }}
    </p>
    <AuthFormError :message-key="errorKey" />
    <TwoFactorCodeField ref="field" v-model="text" v-model:mode="mode" />
    <BaseButton type="submit" block :loading="pending">{{ t('auth.twoFactor.submit') }}</BaseButton>
    <BaseButton variant="secondary" block @click="goBack">{{ t('auth.twoFactor.back') }}</BaseButton>
  </form>
</template>
