<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { twoFactorErrorCodes } from '@calepin/shared'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useFieldErrors } from '@/composables/useFieldErrors'
import { safeRedirect } from '@/helpers/redirect'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import TwoFactorStep from '@/components/auth/TwoFactorStep.vue'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const { pending, errorKey, fieldErrors, submit } = useFormSubmit()
const fieldError = useFieldErrors(fieldErrors)

const form = reactive({ email: '', password: '' })
/** An account with two-factor authentication passes a second step, shown in place. */
const step = ref<'password' | 'two-factor'>('password')

function enterApp() {
  return router.push(safeRedirect(route.query.redirect))
}

async function onSubmit() {
  let outcome: Awaited<ReturnType<typeof auth.login>> = 'signed-in'
  const ok = await submit(async () => {
    outcome = await auth.login(form)
  })
  if (!ok) return
  if (outcome === 'signed-in') return enterApp()
  // The password did its part: it is not kept while the code is typed.
  form.password = ''
  step.value = 'two-factor'
}

/** Back to the password, with the reason when the server stopped waiting for the code. */
function backToPassword(expired: boolean) {
  step.value = 'password'
  errorKey.value = expired ? `common.errors.${twoFactorErrorCodes.challengeExpired}` : null
}
</script>

<template>
  <AuthLayout v-if="step === 'two-factor'" :title="t('auth.twoFactor.title')">
    <TwoFactorStep
      :email="form.email"
      @done="enterApp"
      @back="backToPassword(false)"
      @expired="backToPassword(true)"
    />
  </AuthLayout>
  <AuthLayout v-else :title="t('auth.login.title')">
    <form class="flex flex-col gap-3" novalidate @submit.prevent="onSubmit">
      <AuthFormError :message-key="errorKey" />
      <BaseTextField
        v-model="form.email"
        :label="t('auth.fields.email')"
        type="email"
        autocomplete="email"
        required
        :error="fieldError('email')"
      />
      <BaseTextField
        v-model="form.password"
        :label="t('auth.fields.password')"
        type="password"
        autocomplete="current-password"
        required
        :error="fieldError('password')"
      />
      <BaseButton type="submit" block :loading="pending">{{ t('auth.login.submit') }}</BaseButton>
    </form>
    <div class="mt-6 flex flex-col gap-2 text-sm">
      <BaseLink :to="{ name: 'forgot-password' }">{{ t('auth.login.forgot') }}</BaseLink>
      <p class="text-cocoa-soft">
        {{ t('auth.login.noAccount') }}
        <BaseLink :to="{ name: 'register' }">{{ t('auth.login.toRegister') }}</BaseLink>
      </p>
    </div>
  </AuthLayout>
</template>
